# Form Input Validation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every input in the checkout, cart, admin sign-in and admin product editor is validated by the Zod schema that already governs it on the server, with a visible, localized, accessible error message.

**Architecture:** One projection function in `packages/shared-types` turns a `ZodError` into a map from dotted field path to a normalized issue. The web app maps that issue to an i18n key and renders it through one `<Field>` wrapper. No parallel validation rules; no new dependencies.

**Tech Stack:** Zod 4.4.3, Next.js 16, React 19, next-intl, vitest + @testing-library/react (web), jest + ts-jest (shared-types).

**Spec:** `docs/superpowers/specs/2026-09-03-input-validation-design.md`

## Global Constraints

- **No comments in code.** No `//`, no `/* */`, no JSDoc, in any language or config file. Intent goes into names and test names. Only exceptions: `#` section headers in `.env.example`, and tool pragmas (`// @ts-check`, `eslint-disable`, `prettier-ignore`).
- **No AI attribution.** Commits carry no `Co-Authored-By` for Claude or any tool and no "generated with" footer. No trailers at all.
- **Test first.** Write the failing test, run it, watch it fail, then implement.
- **Money is integer kopiyky.** No floats near a price. `numberFromInput` never rounds, scales, or parses a decimal separator.
- **Run `tsc` after every edit batch.** `pnpm --filter @art-mento/web exec tsc --noEmit` and `pnpm --filter @art-mento/shared-types run type-check`. Vitest and jest do not type check.
- **Commit style:** Conventional Commits, imperative subject under ~55 characters. Body explains why, only when the why is not obvious.
- **The admin editor stays English.** Only the storefront (checkout, cart) gets localized messages.
- Web tests: `src/**/*.spec.ts` run in the `node` project, `src/**/*.spec.tsx` run in `jsdom` with `vitest.setup.ts`. Put a DOM test in a `.tsx` file or it will not have a DOM.

---

### Task 1: Field-error projection in shared-types

**Files:**
- Create: `packages/shared-types/src/validation/field-errors.ts`
- Create: `packages/shared-types/src/validation/field-errors.spec.ts`
- Modify: `packages/shared-types/src/index.ts` (add one export line)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type FieldIssue = { code: string; format?: string; message: string; params: { min?: number; max?: number } }`
  - `type FieldIssues = Record<string, FieldIssue>`
  - `type FieldErrors = Record<string, string>`
  - `const ROOT_FIELD = ''`
  - `fieldIssuesOf(error: ZodError): FieldIssues`
  - `issuesOf<T>(schema: ZodType<T>, value: unknown): FieldIssues`
  - `fieldErrorsOf(error: ZodError): FieldErrors`

Zod 4 issue shapes were confirmed by running Zod 4.4.3 against these schemas. A `too_small` on a string carries `minimum` and `origin: 'string'`; a regex failure is `code: 'invalid_format', format: 'regex'`; an email failure is `code: 'invalid_format', format: 'email'`; an enum failure is `code: 'invalid_value'`; a missing key is `code: 'invalid_type'`. Array indices appear in `path` as numbers.

- [ ] **Step 1: Write the failing test**

Create `packages/shared-types/src/validation/field-errors.spec.ts`:

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @art-mento/shared-types test -- field-errors`
Expected: FAIL — `Cannot find module './field-errors'`.

- [ ] **Step 3: Write the implementation**

Create `packages/shared-types/src/validation/field-errors.ts`:

```ts
import type { ZodError, ZodType } from 'zod';

export const ROOT_FIELD = '';

export interface FieldIssue {
  code: string;
  format?: string;
  message: string;
  params: { min?: number; max?: number };
}

export type FieldIssues = Record<string, FieldIssue>;

export type FieldErrors = Record<string, string>;

const pathOf = (path: readonly PropertyKey[]): string =>
  path.map((segment) => String(segment)).join('.');

const boundsOf = (issue: { minimum?: unknown; maximum?: unknown }): FieldIssue['params'] => {
  const params: FieldIssue['params'] = {};

  if (typeof issue.minimum === 'number') {
    params.min = issue.minimum;
  }

  if (typeof issue.maximum === 'number') {
    params.max = issue.maximum;
  }

  return params;
};

export const fieldIssuesOf = (error: ZodError): FieldIssues => {
  const issues: FieldIssues = {};

  for (const issue of error.issues) {
    const field = pathOf(issue.path);

    if (field in issues) {
      continue;
    }

    const raw = issue as { format?: unknown; minimum?: unknown; maximum?: unknown };

    issues[field] = {
      code: issue.code,
      ...(typeof raw.format === 'string' ? { format: raw.format } : {}),
      message: issue.message,
      params: boundsOf(raw),
    };
  }

  return issues;
};

export const issuesOf = <T>(schema: ZodType<T>, value: unknown): FieldIssues => {
  const parsed = schema.safeParse(value);

  return parsed.success ? {} : fieldIssuesOf(parsed.error);
};

export const fieldErrorsOf = (error: ZodError): FieldErrors =>
  Object.fromEntries(
    Object.entries(fieldIssuesOf(error)).map(([field, issue]) => [field, issue.message]),
  );
```

Add to `packages/shared-types/src/index.ts`, after the existing export lines:

```ts
export * from './validation/field-errors';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/shared-types test -- field-errors`
Expected: PASS, all cases.

- [ ] **Step 5: Type check**

Run: `pnpm --filter @art-mento/shared-types run type-check`
Expected: no output, exit 0.

- [ ] **Step 6: Commit**

```bash
git add packages/shared-types/src/validation packages/shared-types/src/index.ts
git commit -m "feat(shared-types): project zod errors onto fields"
```

---

### Task 2: Validation messages and the key mapping

**Files:**
- Modify: `apps/web/messages/uk.json` (add a `validation` block)
- Modify: `apps/web/messages/en.json` (add a `validation` block)
- Create: `apps/web/src/shared/lib/validation-message.ts`
- Create: `apps/web/src/shared/lib/validation-message.spec.ts`

**Interfaces:**
- Consumes: `FieldIssue` from `@art-mento/shared-types` (Task 1).
- Produces: `messageKeyOf(field: string, issue: FieldIssue): { key: string; params: Record<string, number> }`

The override table exists because two rules share a Zod code with everything else but deserve their own sentence: a Ukrainian phone number is `invalid_format`/`regex` like any other pattern, and a cart quantity is `too_small`/`too_big` like any other number.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/shared/lib/validation-message.spec.ts` (`.ts`, so it runs in the node project):

```ts
import { describe, expect, it } from 'vitest';
import type { FieldIssue } from '@art-mento/shared-types';
import { messageKeyOf } from './validation-message';

const issue = (over: Partial<FieldIssue> = {}): FieldIssue => ({
  code: 'too_small',
  message: 'Too small',
  params: { min: 2 },
  ...over,
});

describe('messageKeyOf', () => {
  it('asks for the field to be filled in when it is missing', () => {
    expect(messageKeyOf('customerName', issue({ code: 'invalid_type', params: {} })).key).toBe(
      'validation.required',
    );
  });

  it('asks for the field to be filled in when it is empty', () => {
    expect(messageKeyOf('customerName', issue({ params: { min: 1 } })).key).toBe(
      'validation.required',
    );
  });

  it('names the minimum length a short value missed', () => {
    expect(messageKeyOf('customerName', issue())).toEqual({
      key: 'validation.tooShort',
      params: { min: 2 },
    });
  });

  it('names the maximum length a long value passed', () => {
    expect(messageKeyOf('customerName', issue({ code: 'too_big', params: { max: 120 } }))).toEqual({
      key: 'validation.tooLong',
      params: { max: 120 },
    });
  });

  it('spells out the phone format rather than showing a regex', () => {
    expect(
      messageKeyOf('customerPhone', issue({ code: 'invalid_format', format: 'regex', params: {} }))
        .key,
    ).toBe('validation.phone');
  });

  it('asks the buyer to check an unparseable email', () => {
    expect(
      messageKeyOf('customerEmail', issue({ code: 'invalid_format', format: 'email', params: {} }))
        .key,
    ).toBe('validation.email');
  });

  it('gives a cart quantity its own range sentence', () => {
    expect(messageKeyOf('quantity', issue({ code: 'too_big', params: { max: 10 } }))).toEqual({
      key: 'validation.quantityRange',
      params: { max: 10 },
    });
  });

  it('gives a cart quantity the same sentence when it is too small', () => {
    expect(messageKeyOf('quantity', issue({ code: 'too_small', params: { min: 1 } })).key).toBe(
      'validation.quantityRange',
    );
  });

  it('asks for a number when the value is not one', () => {
    expect(messageKeyOf('quantity', issue({ code: 'invalid_type', params: {} }))).toEqual({
      key: 'validation.quantityRange',
      params: { max: 10 },
    });
  });

  it('asks for a choice when an option is not one of the allowed values', () => {
    expect(
      messageKeyOf('deliveryMethod', issue({ code: 'invalid_value', params: {} })).key,
    ).toBe('validation.select');
  });

  it('falls back to a generic sentence for a code it does not know', () => {
    expect(messageKeyOf('anything', issue({ code: 'custom', params: {} })).key).toBe(
      'validation.invalid',
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @art-mento/web test -- validation-message`
Expected: FAIL — cannot resolve `./validation-message`.

- [ ] **Step 3: Add the messages**

In `apps/web/messages/uk.json`, add a top-level `validation` block:

```json
  "validation": {
    "required": "Заповніть це поле",
    "tooShort": "Не менше {min} символів",
    "tooLong": "Не більше {max} символів",
    "phone": "Номер у форматі +380671234567",
    "email": "Перевірте адресу пошти",
    "quantityRange": "Від 1 до {max}",
    "select": "Оберіть варіант",
    "invalid": "Перевірте це поле"
  }
```

In `apps/web/messages/en.json`, the same block:

```json
  "validation": {
    "required": "Fill this in",
    "tooShort": "At least {min} characters",
    "tooLong": "At most {max} characters",
    "phone": "A number like +380671234567",
    "email": "Check the email address",
    "quantityRange": "Between 1 and {max}",
    "select": "Choose one",
    "invalid": "Check this field"
  }
```

`validation.quantityRange` interpolates only `{max}`; the lower bound is always 1 and reads better spelled out in both languages.

- [ ] **Step 4: Write the implementation**

Create `apps/web/src/shared/lib/validation-message.ts`:

```ts
import { CART_MAX_QUANTITY, type FieldIssue } from '@art-mento/shared-types';

export interface ValidationMessage {
  key: string;
  params: Record<string, number>;
}

const QUANTITY_FIELDS = new Set(['quantity']);
const PHONE_FIELDS = new Set(['customerPhone']);

const lastSegment = (field: string): string => field.split('.').at(-1) ?? field;

const generic = (issue: FieldIssue): ValidationMessage => {
  if (issue.code === 'invalid_type') {
    return { key: 'validation.required', params: {} };
  }

  if (issue.code === 'too_small') {
    return issue.params.min !== undefined && issue.params.min <= 1
      ? { key: 'validation.required', params: {} }
      : { key: 'validation.tooShort', params: { min: issue.params.min ?? 0 } };
  }

  if (issue.code === 'too_big') {
    return { key: 'validation.tooLong', params: { max: issue.params.max ?? 0 } };
  }

  if (issue.code === 'invalid_format') {
    return issue.format === 'email'
      ? { key: 'validation.email', params: {} }
      : { key: 'validation.invalid', params: {} };
  }

  if (issue.code === 'invalid_value') {
    return { key: 'validation.select', params: {} };
  }

  return { key: 'validation.invalid', params: {} };
};

export const messageKeyOf = (field: string, issue: FieldIssue): ValidationMessage => {
  const name = lastSegment(field);

  if (PHONE_FIELDS.has(name) && issue.code === 'invalid_format') {
    return { key: 'validation.phone', params: {} };
  }

  if (QUANTITY_FIELDS.has(name)) {
    return {
      key: 'validation.quantityRange',
      params: { max: issue.params.max ?? CART_MAX_QUANTITY },
    };
  }

  return generic(issue);
};
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/web test -- validation-message`
Expected: PASS, all cases.

- [ ] **Step 6: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add apps/web/messages apps/web/src/shared/lib/validation-message.ts apps/web/src/shared/lib/validation-message.spec.ts
git commit -m "feat(web): name a message for every validation issue"
```

---

### Task 3: Numeric input parsing

**Files:**
- Create: `apps/web/src/shared/lib/numeric.ts`
- Create: `apps/web/src/shared/lib/numeric.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `numberFromInput(raw: string): number | undefined`

Today the admin form writes `Number(event.target.value)` straight into the draft, so an emptied field becomes `0` and a malformed one becomes `NaN`. Both reach Zod as a wrong-looking value rather than an absent one.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/shared/lib/numeric.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { numberFromInput } from './numeric';

describe('numberFromInput', () => {
  it('reads a whole number', () => {
    expect(numberFromInput('1000')).toBe(1000);
  });

  it('reads a decimal, because a weight in grams is one', () => {
    expect(numberFromInput('3.75')).toBe(3.75);
  });

  it('reads a negative number, leaving the range to the schema', () => {
    expect(numberFromInput('-5')).toBe(-5);
  });

  it('treats an empty field as no value rather than as zero', () => {
    expect(numberFromInput('')).toBeUndefined();
  });

  it('treats a blank field as no value', () => {
    expect(numberFromInput('   ')).toBeUndefined();
  });

  it('treats an unparseable field as no value rather than as NaN', () => {
    expect(numberFromInput('abc')).toBeUndefined();
  });

  it('refuses a partly numeric string instead of reading its prefix', () => {
    expect(numberFromInput('12abc')).toBeUndefined();
  });

  it('refuses infinity', () => {
    expect(numberFromInput('Infinity')).toBeUndefined();
  });

  it('does not scale or round the value it read', () => {
    expect(numberFromInput('4599000')).toBe(4599000);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @art-mento/web test -- numeric`
Expected: FAIL — cannot resolve `./numeric`.

- [ ] **Step 3: Write the implementation**

Create `apps/web/src/shared/lib/numeric.ts`:

```ts
export const numberFromInput = (raw: string): number | undefined => {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return undefined;
  }

  const value = Number(trimmed);

  return Number.isFinite(value) ? value : undefined;
};
```

`Number('12abc')` is `NaN` and `Number('Infinity')` is not finite, so both fall out through the same guard.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm --filter @art-mento/web test -- numeric`
Expected: PASS, all cases.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/shared/lib/numeric.ts apps/web/src/shared/lib/numeric.spec.ts
git commit -m "feat(web): read a number from an input without NaN"
```

---

### Task 4: The Field wrapper and the validation hook

**Files:**
- Create: `apps/web/src/shared/ui/field.tsx`
- Create: `apps/web/src/shared/ui/field.spec.tsx`
- Create: `apps/web/src/shared/lib/use-field-validation.ts`
- Create: `apps/web/src/shared/lib/use-field-validation.spec.tsx`

**Interfaces:**
- Consumes: `FieldIssues`, `issuesOf` from `@art-mento/shared-types` (Task 1); `messageKeyOf` (Task 2).
- Produces:
  - `<Field id label error children />` where `error` is an already-translated string or `undefined`
  - `useFieldValidation<T>(schema: ZodType<T>)` returning
    `{ errorFor(field: string): string | undefined, validate(value: unknown): T | null, blur(field: string, value: unknown): void, showServerIssues(issues: FieldIssues): void, reset(): void, rootError: string | undefined }`

The hook holds two pieces of state: the issues from the last full parse, and whether a submit has been attempted. Before the first submit attempt nothing is shown. After it, `blur(field, value)` re-parses the value the caller passes and updates that one field.

`blur` takes the current value rather than reading one the hook captured at submit time. A captured value is always the value as it was when the submit failed, so the field's error could never clear once the user corrected it. The consuming form therefore builds one `draft()` helper returning the whole form value, and both `validate` and every `onBlur` call it.

- [ ] **Step 1: Write the failing test for Field**

Create `apps/web/src/shared/ui/field.spec.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './field';

describe('Field', () => {
  it('ties the label to the control it labels', () => {
    render(
      <Field id="checkout-name" label="Name">
        <input id="checkout-name" />
      </Field>,
    );

    expect(screen.getByLabelText('Name')).toHaveProperty('id', 'checkout-name');
  });

  it('says nothing while the field is good', () => {
    render(
      <Field id="checkout-name" label="Name">
        <input id="checkout-name" />
      </Field>,
    );

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBeNull();
  });

  it('announces the error and marks the control invalid', () => {
    render(
      <Field id="checkout-name" label="Name" error="Fill this in">
        <input id="checkout-name" />
      </Field>,
    );

    expect(screen.getByRole('alert').textContent).toBe('Fill this in');
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true');
  });

  it('points the control at the message that describes it', () => {
    render(
      <Field id="checkout-name" label="Name" error="Fill this in">
        <input id="checkout-name" />
      </Field>,
    );

    expect(screen.getByLabelText('Name').getAttribute('aria-describedby')).toBe(
      'checkout-name-error',
    );
    expect(screen.getByRole('alert').id).toBe('checkout-name-error');
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @art-mento/web test -- field.spec`
Expected: FAIL — cannot resolve `./field`.

- [ ] **Step 3: Write Field**

Create `apps/web/src/shared/ui/field.tsx`:

```tsx
import { cloneElement, isValidElement, type ReactElement } from 'react';

interface Props {
  id: string;
  label: string;
  error?: string;
  children: ReactElement<Record<string, unknown>>;
}

export function Field({ id, label, error, children }: Props) {
  const errorId = `${id}-error`;
  const control = isValidElement(children)
    ? cloneElement(children, {
        ...(error ? { 'aria-invalid': 'true', 'aria-describedby': errorId } : {}),
      })
    : children;

  return (
    <p className="flex flex-col gap-2">
      <label className="type-micro text-ink-600" htmlFor={id}>
        {label}
      </label>
      {control}
      {error ? (
        <span id={errorId} role="alert" className="text-sm text-sale">
          {error}
        </span>
      ) : null}
    </p>
  );
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @art-mento/web test -- field.spec`
Expected: PASS.

- [ ] **Step 5: Write the failing test for the hook**

Create `apps/web/src/shared/lib/use-field-validation.spec.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';
import messages from '../../../messages/en.json';
import { useFieldValidation } from './use-field-validation';

const schema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().regex(/^\+380\d{9}$/),
});

const onValid = vi.fn();

function Harness() {
  const [customerName, setName] = useState('');
  const [customerPhone, setPhone] = useState('');
  const validation = useFieldValidation(schema);
  const draft = () => ({ customerName, customerPhone });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = validation.validate(draft());

        if (parsed) {
          onValid(parsed);
        }
      }}
    >
      <label htmlFor="name">Name</label>
      <input
        id="name"
        value={customerName}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => validation.blur('customerName', draft())}
      />
      <span data-testid="name-error">{validation.errorFor('customerName') ?? ''}</span>
      <label htmlFor="phone">Phone</label>
      <input
        id="phone"
        value={customerPhone}
        onChange={(event) => setPhone(event.target.value)}
        onBlur={() => validation.blur('customerPhone', draft())}
      />
      <span data-testid="phone-error">{validation.errorFor('customerPhone') ?? ''}</span>
      <button type="submit">Place</button>
    </form>
  );
}

const renderHarness = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Harness />
    </NextIntlClientProvider>,
  );

const nameError = () => screen.getByTestId('name-error').textContent;
const phoneError = () => screen.getByTestId('phone-error').textContent;

describe('useFieldValidation', () => {
  it('says nothing before the form is submitted', async () => {
    renderHarness();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText('Name'));
    await user.tab();

    expect(nameError()).toBe('');
  });

  it('reports every bad field on submit', async () => {
    renderHarness();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Place' }));

    expect(nameError()).toBe(messages.validation.required);
    expect(phoneError()).toBe(messages.validation.phone);
    expect(onValid).not.toHaveBeenCalled();
  });

  it('clears a field error once the value is good', async () => {
    renderHarness();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Place' }));
    await user.type(screen.getByLabelText('Name'), 'Оксана');
    await user.tab();

    expect(nameError()).toBe('');
    expect(phoneError()).toBe(messages.validation.phone);
  });

  it('hands the parsed value back when everything is good', async () => {
    onValid.mockClear();
    renderHarness();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Name'), 'Оксана');
    await user.type(screen.getByLabelText('Phone'), '+380671234567');
    await user.click(screen.getByRole('button', { name: 'Place' }));

    expect(onValid).toHaveBeenCalledWith({
      customerName: 'Оксана',
      customerPhone: '+380671234567',
    });
  });
});
```

`zod` is imported here by the test only. If vitest cannot resolve it from `apps/web`, add `"zod": "^4.4.3"` to `devDependencies` in `apps/web/package.json` and run `pnpm install`. Production web code must keep importing schemas from `@art-mento/shared-types`, never from `zod` directly.

- [ ] **Step 6: Run it to verify it fails**

Run: `pnpm --filter @art-mento/web test -- use-field-validation`
Expected: FAIL — cannot resolve `./use-field-validation`.

- [ ] **Step 7: Write the hook**

Create `apps/web/src/shared/lib/use-field-validation.ts`:

```ts
'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ROOT_FIELD, issuesOf, type FieldIssues } from '@art-mento/shared-types';
import type { ZodType } from 'zod';
import { messageKeyOf } from './validation-message';

export interface FieldValidation<T> {
  errorFor: (field: string) => string | undefined;
  rootError: string | undefined;
  validate: (value: unknown) => T | null;
  blur: (field: string, value: unknown) => void;
  showServerIssues: (issues: FieldIssues) => void;
  reset: () => void;
}

export function useFieldValidation<T>(schema: ZodType<T>): FieldValidation<T> {
  const t = useTranslations();
  const [issues, setIssues] = useState<FieldIssues>({});
  const [attempted, setAttempted] = useState(false);

  const messageFor = useCallback(
    (field: string): string | undefined => {
      const issue = issues[field];

      if (!issue || !attempted) {
        return undefined;
      }

      const { key, params } = messageKeyOf(field, issue);

      return t(key, params);
    },
    [attempted, issues, t],
  );

  const validate = useCallback(
    (value: unknown): T | null => {
      setAttempted(true);

      const parsed = schema.safeParse(value);

      if (parsed.success) {
        setIssues({});

        return parsed.data;
      }

      setIssues(issuesOf(schema, value));

      return null;
    },
    [schema],
  );

  const blur = useCallback(
    (field: string, value: unknown) => {
      if (!attempted) {
        return;
      }

      const next = issuesOf(schema, value);

      setIssues((current) => {
        const merged = { ...current };

        if (next[field]) {
          merged[field] = next[field];
        } else {
          delete merged[field];
        }

        return merged;
      });
    },
    [attempted, schema],
  );

  return {
    errorFor: messageFor,
    rootError: messageFor(ROOT_FIELD),
    validate,
    blur,
    showServerIssues: (serverIssues: FieldIssues) => {
      setAttempted(true);
      setIssues(serverIssues);
    },
    reset: () => {
      setAttempted(false);
      setIssues({});
    },
  };
}
```

`blur` parses the value its caller hands it, so a correction made after a failed submit is seen immediately.

- [ ] **Step 8: Run it to verify it passes**

Run: `pnpm --filter @art-mento/web test -- use-field-validation`
Expected: PASS, all four cases.

- [ ] **Step 9: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add apps/web/src/shared/ui/field.tsx apps/web/src/shared/ui/field.spec.tsx apps/web/src/shared/lib/use-field-validation.ts apps/web/src/shared/lib/use-field-validation.spec.tsx apps/web/package.json
git commit -m "feat(web): show one error per field, once it matters"
```

---

### Task 5: Checkout form

**Files:**
- Modify: `apps/web/src/features/checkout/ui/checkout-form.tsx`
- Modify: `apps/web/src/features/checkout/ui/checkout-form.spec.tsx`
- Modify: `apps/web/src/features/checkout/model/store.ts`

**Interfaces:**
- Consumes: `useFieldValidation` (Task 4), `Field` (Task 4), `placeOrderInputSchema` from `@art-mento/shared-types`.
- Produces: nothing new.

Two existing behaviours change and their tests must change with them:

1. `checkout-form.spec.tsx` currently asserts `field(messages.checkout.phone).validity.valid === false` after a submit with no phone. The form gains `noValidate`, so the browser no longer blocks the submit — but `validity` is still computed by the constraint API, so that assertion still holds. Replace it anyway with an assertion on our own message, which is what a buyer now sees.
2. The store must surface server-side validation issues. `place()` currently flattens every non-OK response into `failure`. Add a `fieldIssues` field alongside it.

- [ ] **Step 1: Write the failing tests**

In `apps/web/src/features/checkout/ui/checkout-form.spec.tsx`, replace the `refuses to submit without a phone` case with these, keeping every other case as is:

```tsx
  it('names the fields the buyer has not filled in, and sends nothing', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(new Response('{}', { status: 201 }));
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(calls).toEqual([]);
    expect(screen.getAllByRole('alert').map((node) => node.textContent)).toContain(
      messages.validation.required,
    );
  });

  it('spells out the phone format when the number is malformed', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '0671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByText(messages.validation.phone)).toBeDefined();
  });

  it('accepts an order with no email, because email is optional', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(
        new Response(
          JSON.stringify({ order: { orderNumber: 'AM-2026-0001' }, confirmationToken: 'b1c2' }),
          { status: 201 },
        ),
      );
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0]) as { customerEmail?: string }).not.toHaveProperty('customerEmail');
  });

  it('rejects an email that is present but malformed', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.email), 'not-an-email');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByText(messages.validation.email)).toBeDefined();
  });

  it('clears a field error as soon as the buyer fixes it', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.checkout.place }));
    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.tab();

    expect(field(messages.checkout.name).getAttribute('aria-invalid')).toBeNull();
  });

  it('lands a server validation complaint on the field it is about', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION',
              message: 'invalid',
              details: {
                issues: {
                  customerPhone: {
                    code: 'invalid_format',
                    format: 'regex',
                    message: 'bad phone',
                    params: {},
                  },
                },
              },
            },
          }),
          { status: 400 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(await screen.findByText(messages.validation.phone)).toBeDefined();
  });
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm --filter @art-mento/web test -- checkout-form`
Expected: FAIL — no `alert` role in the form, no `validation.*` text rendered.

- [ ] **Step 3: Carry server issues in the store**

In `apps/web/src/features/checkout/model/store.ts`, extend the state and the failure branch:

```ts
import type { FieldIssues } from '@art-mento/shared-types';
```

Add to `CheckoutState`:

```ts
  fieldIssues: FieldIssues;
```

Initialise it beside `status` and `failure`:

```ts
  fieldIssues: {},
```

In `place`, set it at the start of the call and from the failure payload:

```ts
    set({ status: 'placing', failure: null, fieldIssues: {} });
```

and inside the `if (!response.ok)` branch:

```ts
      set({
        status: 'failed',
        fieldIssues: payload.error?.details?.issues ?? {},
        failure: {
          code: payload.error?.code ?? 'INTERNAL',
          lines: payload.error?.details?.lines ?? [],
          actualTotalUah: payload.error?.details?.actualTotalUah ?? null,
        },
      });
```

Widen the payload type at the top of the same branch to include the new field:

```ts
      const payload = (await response.json()) as PlacedOrder & {
        error?: {
          code?: string;
          details?: {
            lines?: PriceChangedLine[];
            actualTotalUah?: number;
            issues?: FieldIssues;
          };
        };
      };
```

Set `fieldIssues: {}` in the success branch and in the `catch` branch alongside the existing `set` calls.

- [ ] **Step 4: Wire the form**

In `apps/web/src/features/checkout/ui/checkout-form.tsx`:

Add imports:

```tsx
import { placeOrderInputSchema } from '@art-mento/shared-types';
import { Field } from '@/shared/ui/field';
import { useFieldValidation } from '@/shared/lib/use-field-validation';
```

Inside the component, after the existing `useCheckout` selectors:

```tsx
  const fieldIssues = useCheckout((state) => state.fieldIssues);
  const validation = useFieldValidation(placeOrderInputSchema);
```

Show the server's issues when they arrive:

```tsx
  useEffect(() => {
    if (Object.keys(fieldIssues).length > 0) {
      validation.showServerIssues(fieldIssues);
    }
  }, [fieldIssues, validation]);
```

Import `useEffect` from `react` alongside `useState`.

Add one `draft()` helper above `submit`, so the submit path and every `onBlur` validate the same value:

```tsx
  const draft = () => ({
    customerName,
    customerPhone,
    customerEmail: customerEmail === '' ? undefined : customerEmail,
    deliveryMethod,
    deliveryAddress,
    expectedTotalUah: totalUah,
    idempotencyKey,
  });
```

Replace the body of `submit` with:

```tsx
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = validation.validate(draft());

    if (!parsed) {
      return;
    }

    const placed = await place(parsed);

    if (placed) {
      router.push(`/${locale}/order/${placed.confirmationToken}?pay=1`);
    }
  };
```

Add `noValidate` to the `<form>` element so our messages replace the browser's bubbles.

Replace each of the four `<p className="flex flex-col gap-2">` field blocks with a `<Field>`. The name field becomes:

```tsx
          <Field
            id="checkout-name"
            label={t('checkout.name')}
            error={validation.errorFor('customerName')}
          >
            <input
              id="checkout-name"
              name="customerName"
              required
              minLength={2}
              maxLength={120}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              onBlur={() => validation.blur('customerName', draft())}
              className="rounded-sm border border-ink-300/40 px-4 py-3 text-sm"
            />
          </Field>
```

Do the same for the other three, keeping every existing attribute on the `<input>` and adding only `onBlur`:

- phone: `id="checkout-phone"`, `error={validation.errorFor('customerPhone')}`, `onBlur={() => validation.blur('customerPhone', draft())}`
- email: `id="checkout-email"`, `error={validation.errorFor('customerEmail')}`, `onBlur={() => validation.blur('customerEmail', draft())}`
- address: `id="checkout-address"`, `error={validation.errorFor('deliveryAddress')}`, `onBlur={() => validation.blur('deliveryAddress', draft())}`

The HTML attributes stay: they still drive the mobile keyboard (`type="tel"`, `type="email"`) and they document the rule next to the input. `noValidate` stops them from producing a second, untranslated error.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm --filter @art-mento/web test -- checkout-form`
Expected: PASS, including the untouched cases (`adds the delivery price`, `sends the total it displayed`, `re-renders in place when the price changed`, `says so when there is nothing to order`).

- [ ] **Step 6: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/features/checkout
git commit -m "feat(web): tell the buyer which checkout field is wrong"
```

---

### Task 6: Cart quantity

**Files:**
- Modify: `apps/web/src/features/cart/ui/cart-line.tsx`
- Modify: `apps/web/src/features/cart/ui/cart-drawer.spec.tsx`

**Interfaces:**
- Consumes: `cartQuantitySchema`, `CART_MAX_QUANTITY`, `issuesOf` from `@art-mento/shared-types`; `messageKeyOf` (Task 2); `numberFromInput` (Task 3).
- Produces: nothing new.

`cart-drawer.spec.tsx` has a case named `commits nothing while the typed quantity is out of range` which asserts `quantityField().value` returns to `'2'`. That behaviour is what this task removes: the typed value must stay visible next to the reason it was refused. Rewrite that case.

The quantity field is a single value, not an object, so it does not use `useFieldValidation` — that hook is for form-shaped values. Validating one scalar on commit is three lines.

- [ ] **Step 1: Rewrite the failing test**

In `apps/web/src/features/cart/ui/cart-drawer.spec.tsx`, replace the `commits nothing while the typed quantity is out of range` case with:

```tsx
  it('keeps the refused quantity on screen and says what the limit is', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '99');
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(quantityField().value).toBe('99');
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
    expect(quantityField().getAttribute('aria-invalid')).toBe('true');
  });

  it('refuses a fractional quantity with the same sentence', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '1.5');
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
  });

  it('refuses an emptied quantity rather than treating it as zero', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
  });

  it('clears the quantity error once a good number is committed', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '99');
    await userEvent.tab();
    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '3');
    await userEvent.tab();

    expect(onSetQuantity.mock.calls).toEqual([['AM-1', 3]]);
    expect(
      screen.queryByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeNull();
  });
```

Leave the other quantity cases (`commits a two-digit quantity once`, `commits the typed quantity when the field is submitted with Enter`, `leaves the quantity alone when the field is left untouched`, `drops a typed quantity for the one the server priced`, `locks the quantity while a change is in flight`) unchanged. The last of those still passes: a server-priced quantity resets the draft and must also clear any error.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @art-mento/web test -- cart-drawer`
Expected: FAIL — the value snaps back to `'2'` and no message is rendered.

- [ ] **Step 3: Wire the input**

In `apps/web/src/features/cart/ui/cart-line.tsx`:

Add imports:

```tsx
import { CART_MAX_QUANTITY, cartQuantitySchema, issuesOf, type CartLineView } from '@art-mento/shared-types';
import { messageKeyOf } from '@/shared/lib/validation-message';
import { numberFromInput } from '@/shared/lib/numeric';
```

The existing `CART_MAX_QUANTITY` and `CartLineView` imports merge into that line.

Add error state beside the existing draft state:

```tsx
  const [quantityError, setQuantityError] = useState<string | null>(null);
```

Clear it where the server-priced quantity already resets the draft:

```tsx
  if (pricedQuantity !== line.quantity) {
    setPricedQuantity(line.quantity);
    setDraft(String(line.quantity));
    setQuantityError(null);
  }
```

Replace `commitQuantity` with:

```tsx
  const refuse = (issue: FieldIssue) => {
    const { key, params } = messageKeyOf('quantity', issue);
    setQuantityError(t(key, params));
  };

  const commitQuantity = () => {
    const quantity = numberFromInput(draft);
    const issue = issuesOf(cartQuantitySchema, quantity)[ROOT_FIELD];

    if (quantity === undefined || issue) {
      refuse(issue ?? { code: 'invalid_type', message: 'not a number', params: {} });

      return;
    }

    setQuantityError(null);

    if (quantity !== line.quantity) {
      onSetQuantity(line.sku, quantity);
    }
  };
```

`cartQuantitySchema` is a scalar schema, so a failure has an empty path and lands under the root key — the `ROOT_FIELD` constant Task 1 defines. The `quantity === undefined` branch is what narrows `number | undefined` down to `number` for `onSetQuantity`; do not reach for a cast. In practice `issuesOf` always reports an issue when the value is `undefined`, so the fallback issue is a type-level belt, not a second code path.

Import `FieldIssue` and `ROOT_FIELD` alongside the other `@art-mento/shared-types` imports.

Add the error id and the wiring to the input, keeping every existing attribute:

```tsx
            aria-invalid={quantityError ? 'true' : undefined}
            aria-describedby={quantityError ? `${quantityId}-error` : undefined}
```

Render the message directly after the input, inside the same flex row's parent:

```tsx
        {quantityError ? (
          <p id={`${quantityId}-error`} role="alert" className="text-sm text-sale">
            {quantityError}
          </p>
        ) : null}
```

`<Field>` is not used here: the label is visually hidden (`sr-only`) and the input sits in a row with the remove button, a layout `<Field>` does not produce.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @art-mento/web test -- cart-drawer`
Expected: PASS, every case in the file.

- [ ] **Step 5: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/cart
git commit -m "feat(web): say why a cart quantity was refused"
```

---

### Task 7: Admin sign-in response branches

**Files:**
- Modify: `apps/web/src/features/admin/ui/sign-in-form.tsx`
- Create: `apps/web/src/features/admin/ui/sign-in-form.spec.tsx`

**Interfaces:**
- Consumes: nothing from earlier tasks. The admin UI is English and unlocalized; it does not use `messageKeyOf`.
- Produces: nothing new.

The password is an arbitrary environment value, so the only client-side rule is non-empty, which the disabled submit button already enforces. The defect is the response mapping: `setError(response.status === 401 ? … : 'The editor is not configured.')` shows a configuration error to an editor who has simply been rate-limited. The route already answers 429 with a `retry-after` header.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/features/admin/ui/sign-in-form.spec.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from './sign-in-form';

const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh }) }));

const answer = (status: number, headers: Record<string, string> = {}) => {
  global.fetch = (() =>
    Promise.resolve(new Response(null, { status, headers }))) as unknown as typeof fetch;
};

const signIn = async (password: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('SignInForm', () => {
  beforeEach(() => {
    replace.mockClear();
    refresh.mockClear();
  });

  it('offers no way to submit an empty password', () => {
    render(<SignInForm />);

    expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true);
  });

  it('says the password did not match when it did not', async () => {
    answer(401);
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('That password does not match.')).toBeDefined();
  });

  it('says how long to wait when the attempts ran out', async () => {
    answer(429, { 'retry-after': '900' });
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('Too many attempts. Try again in 900 seconds.')).toBeDefined();
  });

  it('still names the wait when the header is missing', async () => {
    answer(429);
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('Too many attempts. Try again later.')).toBeDefined();
  });

  it('says the editor is unconfigured only when the server says so', async () => {
    answer(500);
    render(<SignInForm />);

    await signIn('anything');

    expect(await screen.findByText('The editor is not configured.')).toBeDefined();
  });

  it('goes to the editor once the password matches', async () => {
    answer(204);
    render(<SignInForm />);

    await signIn('right');

    expect(replace).toHaveBeenCalledWith('/admin');
    expect(refresh).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @art-mento/web test -- sign-in-form`
Expected: FAIL — the 429 cases render "The editor is not configured."

- [ ] **Step 3: Split the branches**

In `apps/web/src/features/admin/ui/sign-in-form.tsx`, add above the component:

```tsx
const failureOf = (response: Response): string => {
  if (response.status === 401) {
    return 'That password does not match.';
  }

  if (response.status === 429) {
    const retryAfter = response.headers.get('retry-after');

    return retryAfter
      ? `Too many attempts. Try again in ${retryAfter} seconds.`
      : 'Too many attempts. Try again later.';
  }

  return 'The editor is not configured.';
};
```

Replace the failure branch inside `submit`:

```tsx
    if (!response.ok) {
      setError(failureOf(response));

      return;
    }
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @art-mento/web test -- sign-in-form`
Expected: PASS, all six cases.

- [ ] **Step 5: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/admin/ui/sign-in-form.tsx apps/web/src/features/admin/ui/sign-in-form.spec.tsx
git commit -m "fix(web): tell a locked out editor to wait, not to fix env"
```

---

### Task 8: Admin product editor, per-field errors

**Files:**
- Modify: `apps/web/src/features/admin/ui/product-form.tsx:72-75` (the `issues` memo) and its field blocks
- Modify: `apps/web/src/features/admin/ui/variant-grid-editor.tsx`
- Modify: `apps/web/src/features/admin/ui/stones-field.tsx`
- Modify: `apps/web/src/features/admin/ui/engraving-field.tsx`
- Create: `apps/web/src/features/admin/ui/product-form.spec.tsx`
- Modify: `apps/web/src/features/admin/ui/variant-grid-editor.spec.tsx`

**Interfaces:**
- Consumes: `fieldIssuesOf`, `fieldErrorsOf`, `ROOT_FIELD` from `@art-mento/shared-types` (Task 1); `numberFromInput` (Task 3).
- Produces: `AdminFieldErrors = FieldErrors` threaded from `ProductForm` into `VariantGrid`, `StonesField` and `EngravingField` as an `errors` prop keyed by full dotted path (`variants.3.priceUah`, `stones.0.caratTotal`, `engraving.maxChars`).

The admin editor keeps its continuous parse — the autosave gate reads `issues.length` — but the parse now produces a `FieldErrors` map instead of an array of `path: message` strings. Zod's own English messages are used verbatim; there is no key mapping here.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/features/admin/ui/product-form.spec.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { ProductForm } from './product-form';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/features/admin/actions', () => ({
  saveProduct: vi.fn(() => Promise.resolve({ ok: true, data: { id: 'p1' } })),
  publish: vi.fn(() => Promise.resolve({ ok: true, data: { skus: [] } })),
  restoreRevision: vi.fn(() => Promise.resolve({ ok: true })),
}));

const draft = (over: Partial<ProductDraftInput> = {}): ProductDraftInput =>
  ({
    slug: 'diamond-times-ring',
    name: { uk: 'Каблучка', en: 'Ring' },
    type: 'ring',
    metal: 'gold',
    metalColors: ['white'],
    fineness: '585',
    hasAssayMark: true,
    stones: [],
    averageWeightGrams: 3.2,
    shippingWeightGrams: 40,
    images: [],
    variants: [
      { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '15', priceUah: 5299000, order: 0 },
    ],
    tags: [],
    relatedProductIds: [],
    ...over,
  }) as ProductDraftInput;

const renderForm = (initial: ProductDraftInput = draft()) =>
  render(
    <ProductForm productId="p1" initial={initial} status="draft" revisions={[]} />,
  );

const slugField = () => screen.getByLabelText('Slug') as HTMLInputElement;

describe('ProductForm', () => {
  it('marks a malformed slug on the field itself', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());
    await user.type(slugField(), 'Not A Slug');

    expect(slugField().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('slug must be lowercase');
  });

  it('says nothing about a field that is good', () => {
    renderForm();

    expect(slugField().getAttribute('aria-invalid')).toBeNull();
  });

  it('reports a duplicate sku as a whole-product problem, not a field one', () => {
    renderForm(
      draft({
        variants: [
          { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '15', priceUah: 5299000, order: 0 },
          { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '16', priceUah: 5299000, order: 1 },
        ],
      }) as ProductDraftInput,
    );

    expect(screen.getByTestId('product-root-error').textContent).not.toBe('');
  });

  it('refuses to publish while any field is bad', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());
    await user.type(slugField(), 'Not A Slug');

    expect(screen.getByRole('button', { name: 'Publish' }).hasAttribute('disabled')).toBe(true);
  });

  it('shows no raw path prefixes any more', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());

    expect(screen.queryByText(/^slug: /)).toBeNull();
  });
});
```

Add to `apps/web/src/features/admin/ui/variant-grid-editor.spec.tsx`:

```tsx
  it('reports an emptied price as no value rather than as NaN', async () => {
    const onChange = vi.fn();
    render(<VariantGrid variants={[variant()]} onChange={onChange} errors={{}} />);
    const user = userEvent.setup();

    await user.clear(screen.getByLabelText('Price for AM-RING-W-16'));

    const variants = onChange.mock.calls.at(-1)?.[0] as VariantInput[];

    expect(variants[0].priceUah).toBeUndefined();
    expect(Number.isNaN(variants[0].priceUah)).toBe(false);
  });

  it('shows the error its parent passed for a variant field', () => {
    render(
      <VariantGrid
        variants={[variant()]}
        onChange={vi.fn()}
        errors={{ 'variants.0.priceUah': 'Too small: expected number to be >0' }}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Too small');
  });
```

That spec file already has a `variant()` factory whose sku is `AM-RING-W-16` and a stateful `Harness`; these two cases render `VariantGrid` directly with a `vi.fn()` so the call can be inspected. `onChange` hands back the whole `VariantInput[]`, which is why the assertion indexes `[0]`. Every existing case in the file must keep passing, so `errors` needs a default of `{}` in `Props` or every existing render site needs the prop added — prefer the default.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm --filter @art-mento/web test -- product-form variant-grid`
Expected: FAIL — no `aria-invalid`, no `product-root-error`, no `errors` prop.

- [ ] **Step 3: Replace the issues memo**

In `apps/web/src/features/admin/ui/product-form.tsx`, replace the memo at lines 72-75:

```tsx
  const errors = useMemo(() => {
    const parsed = productDraftInputSchema.safeParse(draft);

    return parsed.success ? {} : fieldErrorsOf(parsed.error);
  }, [draft]);

  const errorCount = Object.keys(errors).length;
```

Import `fieldErrorsOf` and `ROOT_FIELD` from `@art-mento/shared-types`.

Update the autosave effect and the publish button to read `errorCount` instead of `issues.length`:

```tsx
    if (!productId || errorCount > 0) {
      return;
    }
```

```tsx
              disabled={pending || errorCount > 0}
```

The effect's dependency array changes from `issues.length` to `errorCount`.

- [ ] **Step 4: Add a field helper and wire the inputs**

Add above the component, beside the existing `field` and `label` constants:

```tsx
const errorLine = 'mt-1 block text-sm text-sale';
```

Add inside the component:

```tsx
  const fieldProps = (path: string) => ({
    'aria-invalid': errors[path] ? ('true' as const) : undefined,
    'aria-describedby': errors[path] ? `${path}-error` : undefined,
  });

  const errorFor = (path: string) =>
    errors[path] ? (
      <span id={`${path}-error`} role="alert" className={errorLine}>
        {errors[path]}
      </span>
    ) : null;
```

The slug field becomes:

```tsx
          <label className={label} htmlFor="product-slug">
            <span className={legend}>Slug</span>
            <input
              id="product-slug"
              value={draft.slug}
              onChange={(event) => patch({ slug: event.target.value })}
              className={field}
              {...fieldProps('slug')}
            />
            {errorFor('slug')}
          </label>
```

Apply the same two additions — `{...fieldProps('<path>')}` on the control and `{errorFor('<path>')}` after it — to every remaining input in the file, using these paths:

| Control | Path |
|---|---|
| Slug | `slug` |
| Name uk / en | `name.uk` / `name.en` |
| Type select | `type` |
| Metal select | `metal` |
| Fineness select | `fineness` |
| Coating select | `coating` |
| Gender select | `gender` |
| Subtype | `subtype` |
| Metal colours group | `metalColors` |
| Average weight | `averageWeightGrams` |
| Shipping weight | `shippingWeightGrams` |
| Dimensions | `dimensionsMm.length`, `dimensionsMm.width`, `dimensionsMm.height` |
| Made to order days | `madeToOrderDays` |
| Tags group | `tags` |

Every numeric control in this file changes from `Number(event.target.value)` to `numberFromInput(event.target.value)`. Import it from `@/shared/lib/numeric`.

Replace the sidebar issue dump with a root-level message and a count:

```tsx
        {errorCount > 0 ? (
          <div className="rounded-sm border border-sale/40 p-4">
            <p className="type-micro text-sale">Not ready to publish</p>
            <p data-testid="product-root-error" className="mt-2 text-sm text-ink-600">
              {errors[ROOT_FIELD] ?? `${errorCount} field${errorCount === 1 ? '' : 's'} need fixing`}
            </p>
          </div>
        ) : null}
```

- [ ] **Step 5: Thread errors into the child fields**

Add an `errors: FieldErrors` prop to `VariantGrid`, `StonesField` and `EngravingField`, and pass `errors` down from `ProductForm` where each is rendered.

In each child, render the message for its own path. In `variant-grid-editor.tsx`, each cell's control gains the same pair, with the index in the path:

```tsx
                <input
                  type="number"
                  value={variant.priceUah}
                  onChange={(event) =>
                    update(index, { priceUah: numberFromInput(event.target.value) })
                  }
                  className={`${cell} type-price`}
                  aria-label={`Price for ${variant.sku}`}
                  aria-invalid={errors[`variants.${index}.priceUah`] ? 'true' : undefined}
                />
                {errors[`variants.${index}.priceUah`] ? (
                  <span role="alert" className="block text-sm text-sale">
                    {errors[`variants.${index}.priceUah`]}
                  </span>
                ) : null}
```

Apply the same to `variants.${index}.sku`, `variants.${index}.compareAtPriceUah`, `variants.${index}.weightGrams`, `variants.${index}.size`.

In `stones-field.tsx`, use `stones.${index}.caratTotal`, `stones.${index}.count`, `stones.${index}.color`, `stones.${index}.cut`, `stones.${index}.kind`, `stones.${index}.certificate.number`, `stones.${index}.certificate.lab`.

In `engraving-field.tsx`, use `engraving.maxChars`, `engraving.priceUah`, `engraving.fonts`.

`update(index, { priceUah: numberFromInput(...) })` may now pass `undefined` where the type says `number`. Widen the patch type in the child's `update` signature to `Partial<Record<keyof VariantInput, unknown>>` only if `tsc` demands it; prefer keeping the field optional in the patch type over casting.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm --filter @art-mento/web test`
Expected: PASS, whole web suite — including `seo-field`, `specs-field`, `stones-field`, `engraving-field`, `asset-grid`, `focal-picker` and `revision-list`, which this task must not break.

- [ ] **Step 7: Type check**

Run: `pnpm --filter @art-mento/web exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/features/admin
git commit -m "feat(web): put editor errors on the fields they belong to"
```

---

### Task 9: Whole-suite verification and a real run

**Files:** none created or modified unless a failure is found.

**Interfaces:**
- Consumes: everything from Tasks 1-8.
- Produces: evidence.

Per the working agreement: never claim done without running it, and paste the output.

- [ ] **Step 1: Run every test**

```bash
pnpm test
```

Expected: green across `@art-mento/shared-types`, `@art-mento/api` and `@art-mento/web`.

- [ ] **Step 2: Type check both packages**

```bash
pnpm --filter @art-mento/shared-types run type-check
pnpm --filter @art-mento/web exec tsc --noEmit
pnpm --filter @art-mento/api exec tsc --noEmit
```

Expected: no output from any of the three.

- [ ] **Step 3: Lint**

```bash
pnpm lint
```

Expected: clean. If the linter reports a comment anywhere in the new code, delete the comment — the project forbids them.

- [ ] **Step 4: Start the app**

```bash
rm -f apps/api/tsconfig.build.tsbuildinfo
pnpm --filter @art-mento/api start:dev
PORT=3001 pnpm --filter @art-mento/web dev
```

The API has no `dev` script; `start:dev` is the one. The `rm` is required because `nest build` sets `deleteOutDir` while `tsc --watch` trusts a stale `tsbuildinfo`, so the watcher reports "Found 0 errors" and emits nothing into a directory it just deleted. Port 3000 is held by another project's container on this machine, and `.env` already carries `WEB_URL=http://localhost:3001`.

- [ ] **Step 5: Drive checkout in a browser**

Open `http://localhost:3001/uk/product/gorel/FDERWE-W15`, add to cart, go to `/uk/cart`, click Оформити.

Check by hand:
- Submitting the empty form shows a message under each required field and sends no request (Network tab stays empty).
- Typing `0671234567` in Телефон and submitting shows "Номер у форматі +380671234567".
- Fixing the phone clears that message on blur.
- A complete, valid form places the order and lands on the confirmation page.
- In `/uk/cart`, typing `99` in the quantity keeps `99` on screen with "Від 1 до 10" beneath it.

- [ ] **Step 6: Drive the editor**

Open `http://localhost:3001/admin`, sign in with `ADMIN_PASSWORD` from `.env`, open a product, and clear the slug. The message must appear under the slug field, the Publish button must disable, and the sidebar must no longer show `slug: Too small…`.

- [ ] **Step 7: Report**

Paste the output of Steps 1-3 and say which of the manual checks in Steps 5 and 6 passed. Do not claim the feature works on the strength of the unit tests alone.

---

## Self-Review

**Spec coverage:**

| Spec section | Task |
|---|---|
| 1. Decision, file layout | 1, 2, 3, 4 |
| 2. The projection | 1 |
| 3. Messages | 2 |
| 4. Timing | 4 (hook), 5, 6, 8 |
| 5.1 Checkout | 5 |
| 5.2 Cart quantity | 6 |
| 5.3 Admin sign-in | 7 |
| 5.4 Admin product editor | 8 |
| 6. Money | 3 (no scaling, no rounding), 8 (kopiyky inputs unchanged) |
| 7. Testing | every task, plus 9 |
| 8. Out of scope | nothing implemented |

**Deviation from the spec, deliberate:** the spec describes `fieldErrorsOf` returning `Record<string, string>` whose value is "a message key for the storefront and a message string for the admin". A single function cannot return both. Task 1 splits it: `fieldIssuesOf` returns the normalized issue (the storefront maps it to a key through `messageKeyOf`), and `fieldErrorsOf` returns Zod's own messages (what the admin editor renders). The spec's intent is unchanged; only the shape is.

**Two existing tests change behaviour and are rewritten in place, not deleted:**
- `cart-drawer.spec.tsx` → `commits nothing while the typed quantity is out of range` (Task 6, Step 1)
- `checkout-form.spec.tsx` → `refuses to submit without a phone` (Task 5, Step 1)
