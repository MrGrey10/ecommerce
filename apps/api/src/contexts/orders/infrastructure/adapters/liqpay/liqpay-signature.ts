import { createHash, timingSafeEqual } from 'node:crypto';

export const signPayload = (privateKey: string, data: string): string =>
  createHash('sha1')
    .update(`${privateKey}${data}${privateKey}`, 'utf8')
    .digest('base64');

export const matchesSignature = (expected: string, given: string): boolean => {
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(given, 'utf8');

  return left.length === right.length && timingSafeEqual(left, right);
};

export const encodePayload = (payload: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');

export const decodePayload = (data: string): unknown =>
  JSON.parse(Buffer.from(data, 'base64').toString('utf8')) as unknown;
