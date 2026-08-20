const base = (): string => (process.env.NEXT_PUBLIC_CDN_BASE_URL ?? '').replace(/\/$/, '');

export const cdnUrl = (key: string): string => `${base()}/${key.replace(/^\//, '')}`;
