import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PhotoSource } from './photos.manifest';

export interface ResolvedPhoto {
  key: string;
  source: PhotoSource;
  file: string;
  title: string;
  pageUrl: string;
  author: string;
  license: string;
  width: number;
  height: number;
  lqip: string;
}

const USABLE_LICENSES = [
  'cc0',
  'public domain',
  'cc by 1.0',
  'cc by 2.0',
  'cc by 2.5',
  'cc by 3.0',
  'cc by 4.0',
  'cc by-sa 1.0',
  'cc by-sa 2.0',
  'cc by-sa 2.5',
  'cc by-sa 3.0',
  'cc by-sa 4.0',
  'unsplash license',
];

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const PHOTO_DIRECTORY = join(__dirname, 'photos');

export const isUsableLicense = (license: string): boolean =>
  USABLE_LICENSES.includes(license.trim().toLowerCase());

export const fileNameFor = (key: string, mime: string): string =>
  `${key}.${EXTENSIONS[mime] ?? 'jpg'}`;

export const creditRow = (photo: ResolvedPhoto): string =>
  `| \`${photo.key}\` | [${photo.title}](${photo.pageUrl}) | ${photo.author || 'Unknown author'} | ${photo.license} |`;

export const renderCredits = (photos: ResolvedPhoto[]): string => {
  const rows = [...photos]
    .sort((left, right) => left.key.localeCompare(right.key))
    .map(creditRow)
    .join('\n');

  return `# Media credits

These photographs are **placeholders for development and demo only**. They are not Art Mento pieces.
Replace every one of them with our own photography before launch, and delete this file when none are left.

Fetch them with \`pnpm --filter @art-mento/api media:fetch\`, which regenerates this page.

| Key | Source | Author | Licence |
|---|---|---|---|
${rows}

CC BY and CC BY-SA images require the author credit above to stay visible wherever the image is published.
`;
};

export const readPhoto = (file: string): Buffer => readFileSync(join(PHOTO_DIRECTORY, file));

export const loadLock = (): ResolvedPhoto[] => {
  try {
    return JSON.parse(readFileSync(join(__dirname, 'photos.lock.json'), 'utf8')) as ResolvedPhoto[];
  } catch {
    return [];
  }
};

export const lookupPhoto = (key: string): ResolvedPhoto | undefined =>
  loadLock().find((photo) => photo.key === key);
