# Art Mento — working agreement

Jewelry shop for Ukraine and export. pnpm + Turborepo monorepo: `apps/web` (Next.js 16), `apps/api` (NestJS 11), `packages/shared-types`.

## Hard rules

1. **No comments in code.** No `//`, no `/* */`, no JSDoc, no docstrings, no commented-out code, in any language or config file. Intent goes into names, types and test names; rationale goes into the commit message or `docs/*.md`. Two exceptions, both configuration rather than explanation: `#` section headers in `.env.example`, which group keys by service in a way no key name conveys; and tool pragmas that only work as comments, such as `// @ts-check`, `eslint-disable` and `prettier-ignore`. A pragma earns its place by changing what a tool does, so it carries no prose.
2. **No AI attribution.** Commits and PR bodies carry no `Co-Authored-By` for Claude or any tool, and no "generated with" footer.
3. **Test first.** Write the failing test, watch it fail, then implement. Domain tests need no database; e2e tests run against the real Postgres and Redis from `docker-compose.yml`.
4. **Migrations only.** `synchronize` stays off everywhere, local included. Schema changes are reviewed TypeORM migrations under `apps/api/src/migrations`.
5. **Money is integer kopiyky.** No floats anywhere near a price. Base currency UAH; USD and EUR are display-only.
6. **Never claim done without running it.** Paste the command output; a green run, not an assumption.
7. **Run `tsc` after every edit batch.** Jest does not type check, so a failed edit can leave code that tests pass on and `tsc` rejects.

## Local setup

```bash
nvm use
pnpm install
cp .env.example .env          # then fill the secrets
docker compose up -d          # postgres :5434, redis :6380, minio :9000/:9001
pnpm --filter @art-mento/api migration:run
pnpm dev                      # web :3000, api :4000, editor at /admin
```

Ports differ from the defaults on purpose: 5432, 5433 and 6379 are taken by other local projects.

MinIO stands in for Cloudflare R2 locally. Bucket `artmento-media` is created public-read by the `minio-init` one-shot.

Things that will bite you:

- **Start the web app with `PORT=3000`.** Sourcing the shared `.env` sets `PORT=4000` for the API, and `next start` obeys it, so both apps fight over one port.
- **The web build talks to the API.** `generateStaticParams` fetches the catalog, so the API must be running and the database seeded, or you get a green build with an empty shop. Next also caches those fetches: after re-seeding, clear `.next` before rebuilding.
- **E2e uses its own `artmento_test` database**, created and migrated by `pnpm test:e2e`. It truncates content tables, so never point it at a database you care about.
- **Docker is OrbStack here.** If Postgres, Redis or MinIO vanish, `orb start` brings the daemon back; `open -a OrbStack` does not.

## Commands

| Task | Command |
|---|---|
| all tests | `pnpm test` |
| api unit | `pnpm --filter @art-mento/api test` |
| api e2e | `pnpm --filter @art-mento/api test:e2e` |
| contracts | `pnpm --filter @art-mento/shared-types test` |
| types | `pnpm --filter @art-mento/api exec tsc --noEmit` |
| lint | `pnpm lint` |
| migration | `pnpm --filter @art-mento/api migration:generate src/migrations/Name` |
| seed dev catalog | `pnpm --filter @art-mento/api seed:content` |
| web tests | `pnpm --filter @art-mento/web test` (vitest, not jest) |

## Architecture

One data plane. Content, stock and orders share one PostgreSQL, one schema per bounded context. No hosted CMS: the `content` context in `apps/api` owns product documents and variants, `/admin` in `apps/web` is the editor, media lives in R2 behind `cdn.artmento.com`, rich text is Lexical JSON.

- `apps/api/src/contexts/<ctx>/` — a context is entered only through its `public-api.ts`, or by reacting to a domain event. Never a direct entity or repository import.
- Full layers (`domain/`, `application/`, `infrastructure/`, `api/`) only in contexts that own money, stock or content. Supporting contexts stay flat.
- Publish, order placement and anything else that must be atomic happens in one transaction; everything after commit goes through the outbox.
- `packages/shared-types` holds the Zod contracts the API edge and the web forms both validate against, so both reject the same input.

Decisions and their reasons live in `docs/`: start at `docs/README.md`. Current work plan: `docs/superpowers/plans/2026-08-19-01-own-cms-catalog.md`, spec `docs/superpowers/specs/2026-08-19-own-cms-catalog-design.md`.

## Commit style

Conventional Commits. Subject in the imperative, under ~55 characters. Body explains why, not what, and only when the why is not obvious. No trailers.
