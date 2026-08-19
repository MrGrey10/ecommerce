# Deployment Platform

> **Decision:** one Hetzner Cloud VPS (CPX32, Falkenstein) with Docker Compose behind Caddy, and Cloudflare in front. This replaces the AWS ECS Fargate plan.

## Context

We are a Ukrainian jewelry shop with a few thousand orders per year. One server is enough, with room to spare.

The old plan (`docs/superpowers/specs/2026-04-10-ecommerce-design.md`, section 9) used ECS Fargate, RDS, ElastiCache and CloudFront. That is about $150–250 per month and a lot of Terraform for a VPC before the first page loads. We would pay for elasticity we do not need. This document replaces that section.

## Decision

| Area | Pick | Replaces |
|---|---|---|
| Compute | Hetzner CPX32: 4 vCPU, 8 GB RAM, 160 GB SSD, Falkenstein | ECS Fargate |
| Orchestration | Docker Compose v2, one project per environment | ECS services |
| Proxy and TLS | Caddy with automatic Let's Encrypt and HTTP/3 | ALB and ACM |
| CDN, DNS, WAF | Cloudflare, free plan | CloudFront and Route 53 |
| Database | PostgreSQL 16 container with a named volume | RDS |
| Cache | Redis 7 container with a named volume, `appendonly yes` | ElastiCache |
| Images | GitHub Container Registry | ECR |
| Product photos | Cloudflare R2 bucket, served as `cdn.artmento.com`, resized by `next/image` | S3 plus CloudFront |
| Backups | nightly `pg_dump` to Cloudflare R2, 30 days | RDS snapshots |
| Email | Resend | SES |
| Secrets | GitHub Actions secrets written to `/opt/artmento/.env`, mode 600 | Secrets Manager |
| Errors and uptime | Sentry plus Better Stack heartbeat | CloudWatch |

Latency from Falkenstein to Ukraine is about 25–35 ms, and Cloudflare serves static files anyway. Total cost is about €20–25 per month.

## Layout on the server

```
/opt/artmento/
  docker-compose.yml            production
  docker-compose.staging.yml    staging: same server, separate project and volumes
  .env  .env.staging            secrets, mode 600, never in git
  Caddyfile
  backups/                      staging dumps only. Production dumps go to R2

services: caddy · web (Next.js) · api (NestJS) · postgres · redis · backup (cron sidecar)
```

Caddy terminates TLS and routes by host. `artmento.com` goes to `web:3000`. `artmento.com/api/*` goes to `api:4000`. `staging.artmento.com` goes to the staging project. Only ports 22, 80 and 443 are open. Postgres and Redis are on the Docker network only and are never published to the host.

## Environments

| Environment | Branch | Host | Notes |
|---|---|---|---|
| local | any | developer machine | `docker-compose.yml` for Postgres and Redis. Apps run with `pnpm dev` |
| staging | `develop` | `staging.artmento.com` | same server, separate Compose project, own database and R2 media prefix, `noindex` header |
| production | `main` | `artmento.com` | proxied by Cloudflare |

Staging shares the server on purpose. It costs nothing extra, and if staging starts to slow production down, that is our signal to split. We do not split before we need to.

## Deploy

```
push to main → CI (tests, build) → build web and api images → push to GHCR
             → SSH to the VPS → docker compose pull → docker compose up -d
             → Caddy keeps serving old containers until new ones pass health checks
             → remove old images
```

Health checks: `api` has `/health` (Postgres and Redis reachable), `web` has `/api/health`. Compose uses `depends_on: service_healthy`, so a broken image does not take traffic. Rollback is `docker compose up -d` with the previous image tag. Every image is tagged with a commit SHA, never only `latest`.

Migrations run as a one-off container from the `api` image (`pnpm migration:run`) before the new API starts. A migration must still work with the previous release, because the old container is serving during the swap.

## Backups and recovery

- Nightly `pg_dump -Fc` at 03:00 Kyiv time, uploaded to Cloudflare R2. 30 days of daily dumps, plus one weekly copy kept for a year.
- Redis holds cache and carts. `appendonly` survives a restart. Losing it costs abandoned carts, not orders.
- Content is in the same dump as orders, so a restore brings back both at the same moment. `content.productRevision` is our content history.
- Media lives in R2 with bucket versioning on and a 30-day delete window, so a wrong overwrite is recoverable without a dump.
- **Restore test every quarter:** load the latest dump into staging and start it. A backup nobody restored is not a backup.
- Hetzner snapshot once a week for full server recovery.

## How we scale later

First vertically: CPX32 to CPX42 is a reboot. Next, move Postgres to a managed service such as Hetzner managed or Neon. Then add a second app server and let Caddy balance between them. Cloudflare keeps serving static files. A managed orchestrator is worth it only if orders grow a hundred times.

## Runbook

| Task | Command |
|---|---|
| Tail logs | `docker compose logs -f api web` |
| Restart one service | `docker compose restart api` |
| Roll back | `IMAGE_TAG=<previous-sha> docker compose up -d` |
| Run migrations by hand | `docker compose run --rm api pnpm migration:run` |
| Manual backup | `docker compose exec postgres pg_dump -Fc -U postgres artmento > /tmp/x.dump` |
| Restore into staging | `docker compose -f docker-compose.staging.yml exec -T postgres pg_restore -d artmento_staging < x.dump` |
| Check Redis | `docker compose exec redis redis-cli info keyspace` |
| Check disk before deploy | `df -h /` — image pulls need free space |
| Reload proxy | `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile` |

## Trade-offs

- **We own uptime.** There is no managed failover. If the server dies, we are down until a restore. We accept this now, and this is why the restore test is scheduled.
- One host means one blast radius. Postgres and the apps share CPU, so the backup job runs with `nice` to stay off the request path.
- SSH deploys need a hardened server: key-only login, no root login, `ufw`, automatic security updates, fail2ban.
- Cloudflare is a hard dependency for edge TLS and caching. If it is down, we serve from the origin directly.

## Related

[[infrastructure]] · [[backend-architecture]] · [[system-design]]
