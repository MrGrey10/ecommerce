import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PHOTO_DIRECTORY,
  fileNameFor,
  isUsableLicense,
  renderCredits,
  type ResolvedPhoto,
} from './lib/photos';
import { photoManifest, type PhotoEntry } from './lib/photos.manifest';

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const UNSPLASH_API = 'https://api.unsplash.com/search/photos';
const USER_AGENT = 'art-mento-seed/1.0 (development seed; contact: hello@artmento.com)';
const CREDITS_PATH = join(__dirname, '../../../docs/media-credits.md');
const LOCK_PATH = join(PHOTO_DIRECTORY, '..', 'photos.lock.json');

interface CommonsImageInfo {
  url: string;
  thumburl?: string;
  descriptionurl: string;
  mime: string;
  width: number;
  height: number;
  extmetadata?: Record<string, { value?: string }>;
}

const stripHtml = (value: string): string =>
  value
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const download = async (url: string): Promise<Buffer> => {
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } });

  if (!response.ok) {
    throw new Error(`download of ${url} answered ${response.status}`);
  }

  return Buffer.from(await response.arrayBuffer());
};

const commonsInfo = async (title: string, width: number): Promise<CommonsImageInfo> => {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    titles: title,
    prop: 'imageinfo',
    iiprop: 'url|mime|size|extmetadata',
    iiurlwidth: String(width),
  });

  const response = await fetch(`${COMMONS_API}?${params}`, {
    headers: { 'user-agent': USER_AGENT },
  });

  if (!response.ok) {
    throw new Error(`commons answered ${response.status} for ${title}`);
  }

  const body = (await response.json()) as {
    query?: { pages?: Record<string, { imageinfo?: CommonsImageInfo[] }> };
  };

  const info = Object.values(body.query?.pages ?? {})[0]?.imageinfo?.[0];

  if (!info) {
    throw new Error(`commons knows no file named ${title}`);
  }

  return info;
};

const fromCommons = async (entry: PhotoEntry): Promise<ResolvedPhoto | null> => {
  const info = await commonsInfo(entry.ref, 1600);
  const license = stripHtml(info.extmetadata?.LicenseShortName?.value ?? '');

  if (!isUsableLicense(license)) {
    console.warn(`skipped ${entry.key}: licence "${license || 'unknown'}" is not usable`);

    return null;
  }

  const bytes = await download(info.thumburl ?? info.url);
  const file = fileNameFor(entry.key, info.mime);
  writeFileSync(join(PHOTO_DIRECTORY, file), bytes);

  const preview = await commonsInfo(entry.ref, 16);
  const lqip = await download(preview.thumburl ?? preview.url);

  return {
    key: entry.key,
    source: 'commons',
    file,
    title: entry.ref,
    pageUrl: info.descriptionurl,
    author: stripHtml(info.extmetadata?.Artist?.value ?? ''),
    license,
    width: info.width,
    height: info.height,
    lqip: `data:${info.mime};base64,${lqip.toString('base64')}`,
  };
};

const fromUnsplash = async (entry: PhotoEntry): Promise<ResolvedPhoto | null> => {
  const key = process.env.UNSPLASH_ACCESS_KEY;

  if (!key) {
    console.warn(`skipped ${entry.key}: UNSPLASH_ACCESS_KEY is not set`);

    return null;
  }

  const params = new URLSearchParams({
    query: entry.ref,
    per_page: '1',
    orientation: 'landscape',
    content_filter: 'high',
  });

  const response = await fetch(`${UNSPLASH_API}?${params}`, {
    headers: { authorization: `Client-ID ${key}`, 'user-agent': USER_AGENT },
  });

  if (!response.ok) {
    throw new Error(`unsplash answered ${response.status} for ${entry.ref}`);
  }

  const body = (await response.json()) as {
    results?: {
      urls: { raw: string };
      links: { html: string };
      user: { name: string };
      width: number;
      height: number;
    }[];
  };

  const photo = body.results?.[0];

  if (!photo) {
    console.warn(`skipped ${entry.key}: unsplash found nothing for "${entry.ref}"`);

    return null;
  }

  const bytes = await download(`${photo.urls.raw}&w=2000&fm=jpg&q=80`);
  const file = fileNameFor(entry.key, 'image/jpeg');
  writeFileSync(join(PHOTO_DIRECTORY, file), bytes);

  const lqip = await download(`${photo.urls.raw}&w=16&fm=jpg&q=40`);

  return {
    key: entry.key,
    source: 'unsplash',
    file,
    title: entry.ref,
    pageUrl: photo.links.html,
    author: photo.user.name,
    license: 'Unsplash License',
    width: photo.width,
    height: photo.height,
    lqip: `data:image/jpeg;base64,${lqip.toString('base64')}`,
  };
};

const main = async (): Promise<void> => {
  mkdirSync(PHOTO_DIRECTORY, { recursive: true });

  const resolved: ResolvedPhoto[] = [];

  for (const entry of photoManifest) {
    try {
      const photo =
        entry.source === 'commons' ? await fromCommons(entry) : await fromUnsplash(entry);

      if (photo) {
        resolved.push(photo);
        console.log(`fetched ${photo.key} (${photo.license})`);
      }
    } catch (error) {
      console.warn(`skipped ${entry.key}: ${(error as Error).message}`);
    }
  }

  writeFileSync(LOCK_PATH, `${JSON.stringify(resolved, null, 2)}\n`);
  writeFileSync(CREDITS_PATH, renderCredits(resolved));

  console.log(`\n${resolved.length} of ${photoManifest.length} photos ready in ${PHOTO_DIRECTORY}`);
};

void main();
