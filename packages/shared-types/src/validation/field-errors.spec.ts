import { z } from 'zod';
import { ROOT_FIELD, fieldErrorsOf, fieldIssuesOf, issuesOf } from './field-errors';

const schema = z.object({
  name: z.string().trim().min(2).max(4),
  qty: z.number().int().min(1).max(10),
  method: z.enum(['branch', 'courier']),
  items: z.array(z.object({ sku: z.string().min(4) })),
});

const failure = (value: unknown) => {
  const parsed = schema.safeParse(value);

  if (parsed.success) {
    throw new Error('expected the parse to fail');
  }

  return parsed.error;
};

const valid = { name: 'Ok', qty: 1, method: 'branch' as const, items: [{ sku: 'AM-1234' }] };

describe('fieldIssuesOf', () => {
  it('keys an issue by its field name', () => {
    const issues = fieldIssuesOf(failure({ ...valid, name: 'a' }));

    expect(issues.name).toMatchObject({ code: 'too_small', params: { min: 2 } });
  });

  it('carries the upper bound of a too big value', () => {
    const issues = fieldIssuesOf(failure({ ...valid, qty: 99 }));

    expect(issues.qty).toMatchObject({ code: 'too_big', params: { max: 10 } });
  });

  it('names the format that a badly shaped string failed', () => {
    const emails = z.object({ email: z.email() });
    const parsed = emails.safeParse({ email: 'nope' });

    expect(parsed.success).toBe(false);
    expect(fieldIssuesOf(parsed.error!).email).toMatchObject({
      code: 'invalid_format',
      format: 'email',
    });
  });

  it('keys a missing field by its name rather than dropping it', () => {
    const issues = fieldIssuesOf(failure({ qty: 1, method: 'branch', items: [] }));

    expect(issues.name).toMatchObject({ code: 'invalid_type' });
  });

  it('writes an array index into the path', () => {
    const issues = fieldIssuesOf(failure({ ...valid, items: [{ sku: 'AM-1234' }, { sku: 'x' }] }));

    expect(Object.keys(issues)).toEqual(['items.1.sku']);
  });

  it('keeps the first issue when one field fails twice', () => {
    const twice = z.object({ code: z.string().min(5).regex(/^[A-Z]+$/) });
    const parsed = twice.safeParse({ code: 'ab' });

    expect(parsed.success).toBe(false);
    expect(fieldIssuesOf(parsed.error!).code.code).toBe('too_small');
  });

  it('lands a refinement on the field its path names', () => {
    const prices = z
      .object({ priceUah: z.number(), compareAtPriceUah: z.number() })
      .refine((v) => v.compareAtPriceUah > v.priceUah, {
        message: 'compareAtPriceUah must be above priceUah, it is the old price',
        path: ['compareAtPriceUah'],
      });
    const parsed = prices.safeParse({ priceUah: 100, compareAtPriceUah: 50 });

    expect(parsed.success).toBe(false);
    expect(fieldIssuesOf(parsed.error!).compareAtPriceUah.message).toBe(
      'compareAtPriceUah must be above priceUah, it is the old price',
    );
  });

  it('collects a whole-object refinement under the root key', () => {
    const unique = z
      .object({ skus: z.array(z.string()) })
      .refine((v) => new Set(v.skus).size === v.skus.length, { message: 'skus must be unique' });
    const parsed = unique.safeParse({ skus: ['AM-1', 'AM-1'] });

    expect(parsed.success).toBe(false);
    expect(fieldIssuesOf(parsed.error!)[ROOT_FIELD].message).toBe('skus must be unique');
  });
});

describe('issuesOf', () => {
  it('is empty for a value the schema accepts', () => {
    expect(issuesOf(schema, valid)).toEqual({});
  });

  it('reports the same issues as a failed parse would', () => {
    expect(Object.keys(issuesOf(schema, { ...valid, name: 'a' }))).toEqual(['name']);
  });
});

describe('fieldErrorsOf', () => {
  it('reduces each field to the message Zod wrote for it', () => {
    const errors = fieldErrorsOf(failure({ ...valid, name: 'a' }));

    expect(errors.name).toBe('Too small: expected string to have >=2 characters');
  });
});
