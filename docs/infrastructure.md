# Infrastructure & Tooling

> **Decision:** GitHub is our single control plane (code, CI, registry, secrets). Terraform describes everything in the cloud (Hetzner, Cloudflare, R2). cloud-init prepares the server. No Ansible, no Kubernetes.

## Context

We have one VPS, two containers, one CDN and one DNS zone, see [[deployment-platform]].

There is little infrastructure to describe, but it must be reproducible. If we lose the server, rebuilding it should be one `terraform apply` plus a restore. Everything above provisioning is a Compose file, so a config management tool would only add work.

## Decision

| Area | Pick | Why |
|---|---|---|
| Code, reviews, issues | GitHub | already in use. CI and registry in the same place |
| CI/CD | GitHub Actions | no extra vendor. `ci.yml` already starts Postgres and Redis |
| Container registry | GHCR (`ghcr.io/<org>/artmento-{web,api}`) | free for private repos, same auth as CI |
| IaC | Terraform >= 1.9 with `hetznercloud/hcloud` and `cloudflare/cloudflare` | server, firewall, DNS and R2 bucket as code |
| Server bootstrap | cloud-init inside the Terraform server resource | Docker, ufw, fail2ban, auto updates, deploy user |
| Config management | **none**. Docker Compose is the config | 4 services. Ansible would be extra work |
| Terraform state | Terraform Cloud free tier, or an R2 backend with locking | never a state file in git |
| Secrets | GitHub Actions secrets written to `/opt/artmento/.env`, mode 600 | one source, injected at deploy |
| Errors | Sentry for web and api, source maps uploaded in CI | one tool for both runtimes |
| Uptime | Better Stack monitors plus a cron heartbeat | catches a dead server and a dead backup job |
| Logs | `docker compose logs`, json-file driver, 50 MB x 3 rotation | add Loki only if we really need it |
| Email | Resend with `uk` and `en` templates | simple API, good delivery, no SES sandbox process |
| Analytics | GA4 and Meta Pixel behind cookie consent | marketing needs it |
| Dependencies | Dependabot weekly, grouped per ecosystem | small surface. Old patches are the real risk |

## Repository

pnpm workspace with Turborepo. Node 20, pinned by `.nvmrc`.

```
apps/web                Next.js storefront plus /admin editor
apps/api                NestJS commerce API
packages/shared-types   Locale, Currency, LocalizedString, DTO contracts
infra/terraform         server, firewall, DNS, R2, cloud-init template
infra/compose           docker-compose.yml, staging override, Caddyfile
docs/                   these documents
```

Branches: `main` is production, `develop` is staging, feature branches open a PR into `develop`. `main` and `develop` are protected: PR required, CI green, no force push.

## What Terraform manages

```hcl
hcloud_ssh_key · hcloud_server (cpx32, fsn1, cloud-init user_data)
hcloud_firewall (22 from admin IPs, 80, 443. Egress open)
hcloud_volume (optional data volume for Postgres)
cloudflare_zone_settings · cloudflare_record (A apex, A staging, CAA, MX and TXT for Resend, SPF, DKIM, DMARC)
cloudflare_ruleset (cache rules for /_next/static, bypass for /api/*, /studio, /admin)
cloudflare_r2_bucket (artmento-backups, 30-day lifecycle)
```

Terraform does not manage app deploys or the Stripe and LiqPay dashboards. Those live in their own consoles and are written down as runbook steps. Putting them in HCL would drift faster than it helps.

## Pipelines

**CI** (`ci.yml`, on push and PR to `main` and `develop`): install, build the shared contracts, lint, type check every package, contract tests, API unit tests, migrations, API e2e against Postgres, Redis and MinIO service containers, API build, web tests, then seed content and start the API so the web build can prerender the catalog. A guard step fails the build if no product page was prerendered, because an unreachable content API would otherwise ship an empty shop as a green build.

E2e tests create and migrate their own `artmento_test` database. They truncate content tables between suites, so they must never point at a database holding real or seeded data.

**Deploy** (`deploy.yml`, on push to `main` and `develop`): build both images with SHA and branch tags using Buildx cache, push to GHCR, upload Sentry source maps, SSH to the VPS with a deploy key, write `.env` from secrets, run migrations in a one-off container, `docker compose pull && up -d`, wait for health checks, remove old images. If the health wait fails, old containers keep serving and the job fails loudly.

**Terraform** (`infra.yml`, on PRs that touch `infra/terraform`): `fmt -check`, `validate`, and `plan` posted as a PR comment. `apply` is manual through `workflow_dispatch`, because infrastructure changes need a human.

**Scheduled:** nightly `pg_dump` to R2 at 03:00 Kyiv with a heartbeat ping, weekly Dependabot, and a quarterly restore test reminder as a GitHub issue.

## Secrets list

Stored as GitHub Actions secrets, with separate production and staging environments. Never in git, never in content.

`DATABASE_URL` · `REDIS_URL` · `NEXTAUTH_SECRET` · `ADMIN_PASSWORD` · `REVALIDATE_SECRET` · `PREVIEW_SECRET` · `R2_ACCOUNT_ID` · `R2_BUCKET_MEDIA` · `R2_MEDIA_ACCESS_KEY_ID` and `R2_MEDIA_SECRET_ACCESS_KEY` · `CDN_BASE_URL` · `STRIPE_SECRET_KEY` · `STRIPE_WEBHOOK_SECRET` · `LIQPAY_PUBLIC_KEY` · `LIQPAY_PRIVATE_KEY` · `NOVA_POSHTA_API_KEY` · `UKRPOSHTA_TOKEN` · `EASYPOST_API_KEY` · `RESEND_API_KEY` · `SENTRY_AUTH_TOKEN` · `HCLOUD_TOKEN` · `CLOUDFLARE_API_TOKEN` · `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` · `DEPLOY_SSH_KEY`.

Rotation: payment and cloud tokens every 6 months, and at once if we suspect a leak. `.env.example` lists every key with an empty value, so a missing variable fails at start, not during checkout.

## Accounts we must own

Stripe · LiqPay · Nova Poshta · Укрпошта · EasyPost · Resend · Sentry · Better Stack · Cloudflare · Hetzner · GitHub · Google (Search Console, GA4, Merchant Center) · Meta (Pixel, catalog).

Each account needs a shared owner login with 2FA and a recovery contact. A personal account holding the payment integration is a single point of failure.

## New developer setup

```bash
nvm use                      # Node 20 from .nvmrc
pnpm install
cp .env.example .env         # local DB and Redis URLs, R2 dev bucket keys, local secrets
docker compose up -d         # postgres and redis only
pnpm --filter @art-mento/api migration:run
pnpm --filter @art-mento/api seed:content   # a few products, one collection, demo media
pnpm dev                     # turbo: web on :3000, api on :4000, editor at /admin
```

A new developer needs GitHub (repo and GHCR read) and Sentry (read). Content needs no account: `seed:content` fills a local database, and media goes to a shared `artmento-media-dev` R2 bucket. Payment, carrier and cloud credentials stay with the owner. Local work uses provider sandbox keys and a shipping quote stub.

Crypto is planned as self-custody on Base Sepolia and Sui testnet (see `docs/superpowers/specs/2026-11-12-stripe-and-crypto-payments-design.md`); it has no provider account and no environment variables yet.

### Payment variables

- `PAYMENT_METHODS`: comma list of the rails the API offers, `liqpay` and `stripe`. `.env.example` sets `liqpay`, so a fresh checkout starts without Stripe keys. Listing `stripe` without the two keys below is a configuration error.
- `STRIPE_SECRET_KEY`: test-mode key, `sk_test_` only. There is no live Stripe account.
- `STRIPE_WEBHOOK_SECRET`: the `whsec_` signing secret that `stripe listen` prints.

To try Stripe locally, run `stripe listen --forward-to localhost:4000/api/webhooks/stripe` (4000 is the API port), copy the `whsec_` secret it prints and a test secret key into `.env`, and set `PAYMENT_METHODS=liqpay,stripe`.

## Trade-offs

- Terraform state is remote and locked. Two people applying at the same time would otherwise corrupt the DNS zone.
- Without Ansible the server can drift over time. This is acceptable because all state lives in volumes or R2, so rebuilding from cloud-init is cheap and expected.
- GitHub is a single point of failure for CI, registry and secrets. We accept it. Images can be pulled by SHA and the server keeps running. Only deploys stop.
- Manual `terraform apply` slows infrastructure changes on purpose. DNS and firewall mistakes are the expensive kind.

## Related

[[deployment-platform]] · [[backend-architecture]] · [[system-design]]
