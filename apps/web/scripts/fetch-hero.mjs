import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';

const here = dirname(fileURLToPath(import.meta.url));
const HERO_DIRECTORY = join(here, '../public/hero');
const CREDITS_PATH = join(here, '../../../docs/media-credits.md');

loadEnv({ path: join(here, '../../../.env'), quiet: true });

const WANTED = [
  { id: 'craft', query: 'jewelry ring close up hands', kind: 'video' },
  { id: 'stones', query: 'gemstone jewelry macro', kind: 'video' },
  { id: 'engraving', query: 'goldsmith workshop engraving', kind: 'image' },
];

const key = process.env.PEXELS_API_KEY;

if (!key) {
  console.error('PEXELS_API_KEY is not set, nothing to fetch');
  process.exit(1);
}

const ask = async (url) => {
  const response = await fetch(url, { headers: { authorization: key } });

  if (!response.ok) {
    throw new Error(`pexels answered ${response.status} for ${url}`);
  }

  return response.json();
};

const save = async (url, file) => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`download of ${url} answered ${response.status}`);
  }

  writeFileSync(join(HERO_DIRECTORY, file), Buffer.from(await response.arrayBuffer()));
};

const fetchVideo = async ({ id, query }) => {
  const body = await ask(
    `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=1&orientation=landscape&size=medium`,
  );
  const video = body.videos?.[0];

  if (!video) {
    return null;
  }

  const file = video.video_files
    .filter((candidate) => candidate.width <= 1920)
    .sort((left, right) => right.width - left.width)[0];

  await save(file.link, `${id}.mp4`);
  await save(video.image, `${id}.jpg`);

  return { id, author: video.user.name, page: video.url, kind: 'video' };
};

const fetchPhoto = async ({ id, query }) => {
  const body = await ask(
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=1&orientation=landscape`,
  );
  const photo = body.photos?.[0];

  if (!photo) {
    return null;
  }

  await save(photo.src.large2x, `${id}.jpg`);

  return { id, author: photo.photographer, page: photo.url, kind: 'image' };
};

mkdirSync(HERO_DIRECTORY, { recursive: true });

const credits = [];

for (const wanted of WANTED) {
  try {
    const result = wanted.kind === 'video' ? await fetchVideo(wanted) : await fetchPhoto(wanted);

    if (result) {
      credits.push(result);
      console.log(`fetched hero ${result.id} (${result.kind}) by ${result.author}`);
    } else {
      console.warn(`skipped hero ${wanted.id}: pexels found nothing for "${wanted.query}"`);
    }
  } catch (error) {
    console.warn(`skipped hero ${wanted.id}: ${error.message}`);
  }
}

const rows = credits
  .map((entry) => `| \`hero/${entry.id}\` | [Pexels](${entry.page}) | ${entry.author} | Pexels License |`)
  .join('\n');

console.log(`
${credits.length} of ${WANTED.length} hero assets ready in ${HERO_DIRECTORY}

Add these rows to ${CREDITS_PATH}:

${rows}

Then switch the matching slides in src/shared/config/hero.ts to kind 'video'.`);
