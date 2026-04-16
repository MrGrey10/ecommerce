# Project Setup & Foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Initialize a production-ready monorepo with Next.js 14 (frontend), NestJS (API), PostgreSQL, Redis, next-intl (uk/en i18n), Docker local dev environment, and GitHub Actions CI pipeline.

**Architecture:** Turborepo monorepo with `apps/web` (Next.js 14 App Router) and `apps/api` (NestJS 10). Shared TypeScript types live in `packages/shared-types`. Services communicate via REST. Docker Compose runs PostgreSQL and Redis locally. GitHub Actions runs lint + test + build on every push.

**Tech Stack:** Node.js 20, TypeScript 5, Next.js 14, NestJS 10, TypeORM, PostgreSQL 16, Redis 7, next-intl 3, Tailwind CSS 3, Turborepo 2, pnpm 9, Docker, GitHub Actions

---

## File Map

**Root**
- `package.json` — workspace root, turbo scripts
- `pnpm-workspace.yaml` — pnpm workspace config
- `turbo.json` — Turborepo pipeline config
- `docker-compose.yml` — PostgreSQL + Redis for local dev
- `.env.example` — environment variable template
- `.gitignore` — ignore node_modules, .env, build artifacts

**packages/shared-types/**
- `src/index.ts` — shared TypeScript types (Locale, Currency, LocalizedString)
- `tsconfig.json`
- `package.json`

**apps/api/** (NestJS 10)
- `src/main.ts` — bootstrap, port 4000, CORS, global prefix `/api`
- `src/app.module.ts` — root module (ConfigModule, DatabaseModule, HealthModule)
- `src/health/health.module.ts` — health feature module
- `src/health/health.controller.ts` — GET /api/health → `{ status: 'ok' }`
- `src/health/health.controller.spec.ts` — unit test for health endpoint
- `src/database/database.module.ts` — TypeORM + PostgreSQL setup
- `tsconfig.json`
- `package.json`

**apps/web/** (Next.js 14)
- `src/app/[locale]/layout.tsx` — locale layout with NextIntlClientProvider
- `src/app/[locale]/page.tsx` — home page using useTranslations
- `src/i18n/routing.ts` — defineRouting (locales: ['uk','en'], default: 'uk')
- `src/i18n/request.ts` — getRequestConfig, loads messages by locale
- `middleware.ts` — next-intl locale routing middleware
- `next.config.ts` — wrapped with createNextIntlPlugin
- `messages/uk.json` — Ukrainian UI strings
- `messages/en.json` — English UI strings
- `tailwind.config.ts`
- `tsconfig.json`
- `package.json`

**.github/workflows/**
- `ci.yml` — lint + test + build on push/PR to main and develop

---

## Task 1: Initialize Turborepo Monorepo

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `turbo.json`
- Create: `.gitignore`

- [ ] **Step 1: Install pnpm globally**

```bash
npm install -g pnpm@9
pnpm --version
```

Expected: `9.x.x`

- [ ] **Step 2: Create root package.json**

```json
{
  "name": "art-mento",
  "private": true,
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "test": "turbo run test",
    "lint": "turbo run lint"
  },
  "devDependencies": {
    "turbo": "^2.0.0",
    "typescript": "^5.4.0"
  },
  "engines": {
    "node": ">=20.0.0",
    "pnpm": ">=9.0.0"
  }
}
```

- [ ] **Step 3: Create pnpm-workspace.yaml**

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **Step 4: Create turbo.json**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "test": {
      "dependsOn": ["^build"]
    },
    "lint": {}
  }
}
```

- [ ] **Step 5: Create .gitignore**

```
node_modules/
.env
.env.local
.next/
dist/
*.tsbuildinfo
```

- [ ] **Step 6: Install root dependencies and init git**

```bash
pnpm install
git init
git add .
git commit -m "feat: initialize turborepo monorepo"
```

Expected: initial commit with root config files

---

## Task 2: Create shared-types package

**Files:**
- Create: `packages/shared-types/package.json`
- Create: `packages/shared-types/tsconfig.json`
- Create: `packages/shared-types/src/index.ts`

- [ ] **Step 1: Create directory**

```bash
mkdir -p packages/shared-types/src
```

- [ ] **Step 2: Create packages/shared-types/package.json**

```json
{
  "name": "@art-mento/shared-types",
  "version": "0.0.1",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts"
}
```

- [ ] **Step 3: Create packages/shared-types/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "declaration": true
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Create packages/shared-types/src/index.ts**

```typescript
export type Locale = 'uk' | 'en';
export type Currency = 'USD' | 'UAH';

export interface LocalizedString {
  uk: string;
  en: string;
}
```

- [ ] **Step 5: Commit**

```bash
git add packages/
git commit -m "feat: add shared-types package"
```

---

## Task 3: Scaffold NestJS API app

**Files:**
- Create: `apps/api/` (NestJS scaffold)
- Modify: `apps/api/src/main.ts`
- Modify: `apps/api/package.json` (add shared-types)

- [ ] **Step 1: Scaffold NestJS app**

```bash
mkdir -p apps
cd apps
pnpm dlx @nestjs/cli new api --package-manager pnpm --skip-git
cd ..
```

Expected: `apps/api/` created with NestJS scaffold including `src/app.module.ts`, `src/app.controller.ts`, `src/app.service.ts`

- [ ] **Step 2: Replace apps/api/src/main.ts**

```typescript
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.WEB_URL ?? 'http://localhost:3000',
  });
  app.setGlobalPrefix('api');
  await app.listen(process.env.PORT ?? 4000);
}

bootstrap();
```

- [ ] **Step 3: Add shared-types to apps/api/package.json dependencies**

Open `apps/api/package.json` and add to `"dependencies"`:

```json
"@art-mento/shared-types": "workspace:*"
```

- [ ] **Step 4: Install and verify API starts**

```bash
pnpm install
cd apps/api
pnpm run start:dev
```

Expected: `Application is running on: http://[::1]:4000`

Test: open another terminal and run:
```bash
curl http://localhost:4000/api
```
Expected: `Hello World!`

Stop with Ctrl+C.

- [ ] **Step 5: Commit**

```bash
cd ../..
git add apps/api
git commit -m "feat: scaffold NestJS API app on port 4000"
```

---

## Task 4: Health endpoint (TDD)

**Files:**
- Create: `apps/api/src/health/health.controller.spec.ts`
- Create: `apps/api/src/health/health.controller.ts`
- Create: `apps/api/src/health/health.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create health directory and write failing test**

```bash
mkdir apps/api/src/health
```

Create `apps/api/src/health/health.controller.spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns status ok', () => {
    expect(controller.check()).toEqual({ status: 'ok' });
  });
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd apps/api
pnpm run test -- --testPathPattern health
```

Expected: `FAIL` — `Cannot find module './health.controller'`

- [ ] **Step 3: Create apps/api/src/health/health.controller.ts**

```typescript
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check(): { status: string } {
    return { status: 'ok' };
  }
}
```

- [ ] **Step 4: Create apps/api/src/health/health.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
```

- [ ] **Step 5: Update apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';

@Module({
  imports: [HealthModule],
})
export class AppModule {}
```

- [ ] **Step 6: Run test to confirm it passes**

```bash
cd apps/api
pnpm run test -- --testPathPattern health
```

Expected: `PASS apps/api/src/health/health.controller.spec.ts` — 1 test passed

- [ ] **Step 7: Commit**

```bash
cd ../..
git add apps/api/src/health apps/api/src/app.module.ts
git commit -m "feat: add GET /api/health endpoint"
```

---

## Task 5: Scaffold Next.js web app

**Files:**
- Create: `apps/web/` (Next.js 14 scaffold)
- Modify: `apps/web/package.json` (add shared-types)

- [ ] **Step 1: Scaffold Next.js app**

```bash
cd apps
pnpm dlx create-next-app@latest web \
  --typescript \
  --tailwind \
  --app \
  --src-dir \
  --eslint \
  --import-alias "@/*"
cd ..
```

When prompted for anything extra, accept defaults.

Expected: `apps/web/` created

- [ ] **Step 2: Add shared-types to apps/web/package.json dependencies**

Open `apps/web/package.json` and add to `"dependencies"`:

```json
"@art-mento/shared-types": "workspace:*"
```

- [ ] **Step 3: Install and verify web starts**

```bash
pnpm install
cd apps/web
pnpm run dev
```

Expected: `ready - started server on 0.0.0.0:3000`

Visit http://localhost:3000 — default Next.js page. Stop with Ctrl+C.

- [ ] **Step 4: Commit**

```bash
cd ../..
git add apps/web
git commit -m "feat: scaffold Next.js 14 web app"
```

---

## Task 6: Set up next-intl (uk/en routing)

**Files:**
- Create: `apps/web/messages/uk.json`
- Create: `apps/web/messages/en.json`
- Create: `apps/web/src/i18n/routing.ts`
- Create: `apps/web/src/i18n/request.ts`
- Create: `apps/web/middleware.ts`
- Create: `apps/web/src/app/[locale]/layout.tsx`
- Create: `apps/web/src/app/[locale]/page.tsx`
- Modify: `apps/web/next.config.ts`
- Delete: `apps/web/src/app/layout.tsx`, `apps/web/src/app/page.tsx`

- [ ] **Step 1: Install next-intl**

```bash
cd apps/web
pnpm add next-intl
cd ../..
```

- [ ] **Step 2: Create apps/web/messages/uk.json**

```json
{
  "home": {
    "title": "Art Mento — 3D моделі персонажів",
    "description": "Унікальні 3D друковані та розфарбовані моделі героїв коміксів, фільмів та книг"
  },
  "nav": {
    "catalog": "Каталог",
    "cart": "Кошик"
  }
}
```

- [ ] **Step 3: Create apps/web/messages/en.json**

```json
{
  "home": {
    "title": "Art Mento — 3D Character Models",
    "description": "Unique 3D printed and painted models of heroes from comics, movies and books"
  },
  "nav": {
    "catalog": "Catalog",
    "cart": "Cart"
  }
}
```

- [ ] **Step 4: Create apps/web/src/i18n/routing.ts**

```typescript
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['uk', 'en'] as const,
  defaultLocale: 'uk',
});
```

- [ ] **Step 5: Create apps/web/src/i18n/request.ts**

```typescript
import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale || !(routing.locales as readonly string[]).includes(locale)) {
    locale = routing.defaultLocale;
  }
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
```

- [ ] **Step 6: Create apps/web/middleware.ts**

```typescript
import createMiddleware from 'next-intl/middleware';
import { routing } from './src/i18n/routing';

export default createMiddleware(routing);

export const config = {
  matcher: ['/((?!_next|studio|admin|api|.*\\..*).*)'],
};
```

- [ ] **Step 7: Update apps/web/next.config.ts**

```typescript
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {};

export default withNextIntl(nextConfig);
```

- [ ] **Step 8: Remove root app layout and page, create locale versions**

```bash
rm apps/web/src/app/layout.tsx apps/web/src/app/page.tsx
mkdir -p "apps/web/src/app/[locale]"
```

- [ ] **Step 9: Create apps/web/src/app/[locale]/layout.tsx**

```typescript
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!(routing.locales as readonly string[]).includes(locale)) {
    notFound();
  }

  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 10: Create apps/web/src/app/[locale]/page.tsx**

```typescript
import { useTranslations } from 'next-intl';

export default function HomePage() {
  const t = useTranslations('home');
  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <p className="mt-2 text-gray-600">{t('description')}</p>
    </main>
  );
}
```

- [ ] **Step 11: Verify i18n routing works**

```bash
cd apps/web
pnpm run dev
```

- Visit http://localhost:3000 → redirects to http://localhost:3000/uk, shows Ukrainian text
- Visit http://localhost:3000/en → shows English text
- Visit http://localhost:3000/uk → shows Ukrainian text

Stop with Ctrl+C.

- [ ] **Step 12: Commit**

```bash
cd ../..
git add apps/web
git commit -m "feat: set up next-intl with uk/en locale routing"
```

---

## Task 7: Docker Compose for local development

**Files:**
- Create: `docker-compose.yml`
- Create: `.env.example`

- [ ] **Step 1: Create .env.example**

```bash
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/artmento

# Redis
REDIS_URL=redis://localhost:6379

# API
PORT=4000
WEB_URL=http://localhost:3000

# Web
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

- [ ] **Step 2: Create .env from example**

```bash
cp .env.example .env
```

- [ ] **Step 3: Create docker-compose.yml**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: artmento
    ports:
      - '5432:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    volumes:
      - redis_data:/data
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

- [ ] **Step 4: Start services and verify**

```bash
docker compose up -d postgres redis
```

Expected:
```
✔ Container artmento-postgres-1  Started
✔ Container artmento-redis-1     Started
```

Verify PostgreSQL:
```bash
docker compose exec postgres psql -U postgres -c '\l'
```
Expected: `artmento` database listed

Verify Redis:
```bash
docker compose exec redis redis-cli ping
```
Expected: `PONG`

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml .env.example .gitignore
git commit -m "feat: add Docker Compose for local dev (postgres + redis)"
```

---

## Task 8: NestJS database connection (TypeORM + PostgreSQL)

**Files:**
- Create: `apps/api/src/database/database.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/package.json`

- [ ] **Step 1: Install dependencies**

```bash
cd apps/api
pnpm add @nestjs/typeorm typeorm pg @nestjs/config
cd ../..
```

- [ ] **Step 2: Create apps/api/src/database/database.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('DATABASE_URL'),
        entities: [__dirname + '/../**/*.entity{.ts,.js}'],
        synchronize: process.env.NODE_ENV !== 'production',
        logging: process.env.NODE_ENV === 'development',
      }),
    }),
  ],
})
export class DatabaseModule {}
```

- [ ] **Step 3: Update apps/api/src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    HealthModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 4: Run existing health test to confirm it still passes**

```bash
cd apps/api
pnpm run test -- --testPathPattern health
```

Expected: `PASS` — 1 test passed (DatabaseModule is not loaded in unit tests)

- [ ] **Step 5: Verify API connects to DB at runtime**

Ensure Docker Compose is running (`docker compose up -d postgres redis`), then:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/artmento pnpm run start:dev
```

Expected: app starts on port 4000 with no `ECONNREFUSED` or TypeORM errors

Test the endpoint:
```bash
curl http://localhost:4000/api/health
```
Expected: `{"status":"ok"}`

Stop with Ctrl+C.

- [ ] **Step 6: Commit**

```bash
cd ../..
git add apps/api/src/database apps/api/src/app.module.ts apps/api/package.json
git commit -m "feat: connect NestJS to PostgreSQL via TypeORM"
```

---

## Task 9: GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create workflows directory**

```bash
mkdir -p .github/workflows
```

- [ ] **Step 2: Create .github/workflows/ci.yml**

```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: artmento_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install

      - name: Test API
        working-directory: apps/api
        run: pnpm run test
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/artmento_test

      - name: Build API
        working-directory: apps/api
        run: pnpm run build
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/artmento_test

      - name: Build Web
        working-directory: apps/web
        run: pnpm run build
```

- [ ] **Step 3: Commit**

```bash
git add .github
git commit -m "ci: add GitHub Actions CI pipeline (test + build)"
```

---

## Self-Review

**Spec coverage:**
- Turborepo monorepo ✓ (Task 1)
- Next.js 14 App Router ✓ (Task 5)
- NestJS 10 ✓ (Tasks 3, 4)
- PostgreSQL via TypeORM ✓ (Task 8)
- Redis в docker-compose ✓ (Task 7)
- next-intl uk/en routing ✓ (Task 6)
- Shared TypeScript types ✓ (Task 2)
- GitHub Actions CI ✓ (Task 9)

**Placeholder scan:** No TBD/TODO found.

**Type consistency:**
- `Locale = 'uk' | 'en'` defined in shared-types, used consistently in routing.ts
- `HealthController.check()` returns `{ status: string }` in both spec and implementation
- `DatabaseModule` injected via `ConfigService` consistently in app.module.ts
