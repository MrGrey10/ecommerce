import { photoManifest } from './photos.manifest';
import {
  creditRow,
  fileNameFor,
  isUsableLicense,
  renderCredits,
  type ResolvedPhoto,
} from './photos';
import { seedProducts } from './fixtures';

const resolved = (overrides: Partial<ResolvedPhoto> = {}): ResolvedPhoto => ({
  key: 'ring-solitaire',
  source: 'commons',
  file: 'ring-solitaire.jpg',
  title: 'File:Example ring.jpg',
  pageUrl: 'https://commons.wikimedia.org/wiki/File:Example_ring.jpg',
  author: 'Jane Doe',
  license: 'CC BY-SA 4.0',
  width: 1600,
  height: 1600,
  lqip: 'data:image/jpeg;base64,AA==',
  ...overrides,
});

describe('isUsableLicense', () => {
  it.each(['CC0', 'Public domain', 'CC BY 2.0', 'CC BY 4.0', 'CC BY-SA 4.0'])(
    'accepts %s',
    (license) => {
      expect(isUsableLicense(license)).toBe(true);
    },
  );

  it.each(['CC BY-NC 4.0', 'CC BY-ND 4.0', 'Fair use', 'All rights reserved', ''])(
    'refuses %s',
    (license) => {
      expect(isUsableLicense(license)).toBe(false);
    },
  );

  it('refuses a licence it has never heard of, rather than assuming', () => {
    expect(isUsableLicense('Bespoke Museum Licence 1.0')).toBe(false);
  });
});

describe('fileNameFor', () => {
  it('names the file after the manifest key, never after the remote title', () => {
    expect(fileNameFor('ring-solitaire', 'image/jpeg')).toBe('ring-solitaire.jpg');
  });

  it('keeps png as png', () => {
    expect(fileNameFor('chain-met', 'image/png')).toBe('chain-met.png');
  });
});

describe('creditRow', () => {
  it('credits author, licence and source page', () => {
    const row = creditRow(resolved());

    expect(row).toContain('Jane Doe');
    expect(row).toContain('CC BY-SA 4.0');
    expect(row).toContain('https://commons.wikimedia.org/wiki/File:Example_ring.jpg');
  });

  it('says the author is unknown rather than leaving a hole', () => {
    expect(creditRow(resolved({ author: '' }))).toContain('Unknown author');
  });
});

describe('renderCredits', () => {
  it('lists every photo once, sorted by key', () => {
    const page = renderCredits([
      resolved({ key: 'pendant-opal', file: 'pendant-opal.jpg' }),
      resolved({ key: 'chain-met', file: 'chain-met.jpg' }),
    ]);

    expect(page.indexOf('chain-met')).toBeLessThan(page.indexOf('pendant-opal'));
  });

  it('warns that the photos are placeholders, not our jewelry', () => {
    expect(renderCredits([resolved()]).toLowerCase()).toContain('placeholder');
  });
});

describe('photo manifest', () => {
  it('gives every seed product a photo', () => {
    const missing = seedProducts
      .filter((seed) => !photoManifest.some((entry) => entry.key === seed.image.photoKey))
      .map((seed) => seed.product.slug);

    expect(missing).toEqual([]);
  });

  it('has no duplicate keys', () => {
    const keys = photoManifest.map((entry) => entry.key);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('points every commons entry at a File: title', () => {
    const wrong = photoManifest
      .filter((entry) => entry.source === 'commons' && !entry.ref.startsWith('File:'))
      .map((entry) => entry.key);

    expect(wrong).toEqual([]);
  });

  it('describes every photo in both locales', () => {
    const missing = photoManifest
      .filter((entry) => !entry.alt.uk.trim() || !entry.alt.en.trim())
      .map((entry) => entry.key);

    expect(missing).toEqual([]);
  });
});
