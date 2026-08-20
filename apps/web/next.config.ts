import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(process.cwd(), '../../.env'), quiet: true });

process.env.API_URL ??= process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const cdn = process.env.NEXT_PUBLIC_CDN_BASE_URL
  ? new URL(process.env.NEXT_PUBLIC_CDN_BASE_URL)
  : undefined;

const isLocalHost = (hostname?: string) =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

const nextConfig: NextConfig = {
  images: cdn
    ? {
        dangerouslyAllowLocalIP: isLocalHost(cdn.hostname),
        remotePatterns: [
          {
            protocol: cdn.protocol.replace(':', '') as 'http' | 'https',
            hostname: cdn.hostname,
            port: cdn.port,
            pathname: '/**',
          },
        ],
      }
    : undefined,
};

export default withNextIntl(nextConfig);
