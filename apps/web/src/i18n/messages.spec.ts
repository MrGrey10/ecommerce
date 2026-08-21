import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import uk from '../../messages/uk.json';

const SOURCE = resolve(__dirname, '..');
const LITERAL_KEY = /\bt\(\s*'([a-zA-Z][\w.]*)'/g;

const sourceFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }

    return /\.tsx?$/.test(entry) && !/\.spec\.tsx?$/.test(entry) ? [path] : [];
  });

const lookup = (messages: Record<string, unknown>, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object' && part in node) {
      return (node as Record<string, unknown>)[part];
    }

    return undefined;
  }, messages);

const NAMESPACE = /(?:useTranslations|getTranslations)\(\s*'([\w.]+)'/g;
const NAMESPACE_OPTION = /namespace:\s*'([\w.]+)'/g;

const namespacesOf = (contents: string): string[] => [
  '',
  ...[...contents.matchAll(NAMESPACE)].map((match) => match[1]),
  ...[...contents.matchAll(NAMESPACE_OPTION)].map((match) => match[1]),
];

const requestedKeys = (): { file: string; key: string; candidates: string[] }[] =>
  sourceFiles(SOURCE).flatMap((file) => {
    const contents = readFileSync(file, 'utf8');
    const namespaces = namespacesOf(contents);

    return [...contents.matchAll(LITERAL_KEY)].map((match) => ({
      file,
      key: match[1],
      candidates: namespaces.map((namespace) =>
        namespace ? `${namespace}.${match[1]}` : match[1],
      ),
    }));
  });

describe('messages', () => {
  it('has both locales carrying exactly the same keys', () => {
    const flatten = (messages: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(messages).flatMap(([key, value]) =>
        value && typeof value === 'object'
          ? flatten(value as Record<string, unknown>, `${prefix}${key}.`)
          : [`${prefix}${key}`],
      );

    expect(flatten(uk).sort()).toEqual(flatten(en).sort());
  });

  it('resolves every literal key the components ask for', () => {
    const missing = requestedKeys().filter(
      ({ candidates }) =>
        !candidates.some(
          (candidate) =>
            lookup(uk, candidate) !== undefined && lookup(en, candidate) !== undefined,
        ),
    );

    expect(missing.map(({ key }) => key)).toEqual([]);
  });
});
