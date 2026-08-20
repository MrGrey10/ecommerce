import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(process.cwd(), '../../.env'), quiet: true });

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const cdnBaseUrl = process.env.NEXT_PUBLIC_CDN_BASE_URL;

const nextConfig: NextConfig = {
  env: {
    REVALIDATE_SECRET: process.env.REVALIDATE_SECRET ?? '',
    PREVIEW_SECRET: process.env.PREVIEW_SECRET ?? '',
    API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api',
  },
  images: cdnBaseUrl
    ? {
        remotePatterns: [
          {
            protocol: new URL(cdnBaseUrl).protocol.replace(':', '') as 'http' | 'https',
            hostname: new URL(cdnBaseUrl).hostname,
            port: new URL(cdnBaseUrl).port,
            pathname: '/**',
          },
        ],
      }
    : undefined,
};

export default withNextIntl(nextConfig);
