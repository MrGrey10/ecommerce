# Form Input Validation — Design Spec

**Date:** 2026-09-03
**Project:** Art Mento
**Scope:** Checkout form, cart quantity, admin sign-in, admin product editor. One shared field-error projection driven by the Zod contracts that already exist in `packages/shared-types`.

---

## 1. Decision

Every input in the app is validated by the Zod schema that already governs its value on the server. No parallel rules in the UI.

Today the rules live in three unrelated places and disagree:

| Surface | What validates today |
|---|---|
| Checkout | HTML attributes only (`required`, `minLength`, `pattern="\+380[0-9]{9}"`). The browser blocks a bad submit with a bubble in the browser's language, not the site's. A server 400 collapses into one generic banner. |
| Cart quantity | `commitQuantity` silently restores the previous value. The customer is told nothing. |
| Admin sign-in | Only `password.length === 0`. A 429 from the rate limiter renders "The editor is not configured." |
| Admin product editor | `productDraftInputSchema.safeParse(draft)` runs on every keystroke, but its output is dumped as raw `slug: Too small` strings in the sidebar, capped at six, unattached to any field. |

The fix is one projection function plus one presentational wrapper. The schemas stay where they are.

```
packages/shared-types
  src/validation/field-errors.ts     fieldErrorsOf(ZodError) -> FieldErrors
  src/validation/field-errors.spec.ts

apps/web/src
  shared/ui/field.tsx                <Field> label + control + error line, wired for a11y
  shared/lib/validate.ts             useFieldValidation: submit/blur state machine
  shared/lib/numeric.ts              numberFromInput: '' -> undefined, garbage -> undefined
```

`fieldErrorsOf` belongs to `shared-types`, not to the web app: `apps/web` has no direct `zod` dependency (it reaches Zod transitively through `@art-mento/shared-types`), and the package is already the agreed home for anything the API edge and the web forms both validate against.

---

## 2. The projection

```ts
export type FieldErrors = Record<string, string>;
```

Keys are dotted paths as Zod reports them, with array indices inline: `customerPhone`, `variants.3.priceUah`, `stones.0.certificate.number`.

Rules:

- **First issue per path wins.** A field shows one message, never a stack.
- **Paths are preserved verbatim.** A `superRefine` that sets `path: ['compareAtPriceUah']` lands on that field, not on the form root.
- **Root-level issues** (a `superRefine` with an empty path, such as the duplicate-SKU check) collect under the reserved key `''`, rendered as a form-level message.

The value is a message *key* for the storefront and a message *string* for the admin editor. The two consumers differ because the admin UI is already English throughout — `Sign in`, `Save draft`, `Not ready to publish` — and localizing it is out of scope here.

---

## 3. Messages

A new `validation` block in `apps/web/messages/uk.json` and `en.json`:

| Key | uk | en |
|---|---|---|
| `validation.required` | Заповніть це поле | Fill this in |
| `validation.tooShort` | Не менше {min} символів | At least {min} characters |
| `validation.tooLong` | Не більше {max} символів | At most {max} characters |
| `validation.phone` | Номер у форматі +380671234567 | A number like +380671234567 |
| `validation.email` | Перевірте адресу пошти | Check the email address |
| `validation.quantityRange` | Від 1 до {max} | Between 1 and {max} |
| `validation.number` | Введіть число | Enter a number |
| `validation.select` | Оберіть варіант | Choose one |

An issue maps to a key by `issue.code`, with a per-schema override table for the cases where the code is too generic to be useful: `ukrainianPhoneSchema` and `cartQuantitySchema` both produce `invalid_format` / `too_small`, but deserve their own sentences. Interpolation params (`{min}`, `{max}`) come from the issue itself.

---

## 4. Timing

- An untouched field is never marked invalid. No red before the customer has finished typing.
- Submit validates the whole form. If it fails, the network call does not happen and focus moves to the first invalid field.
- After a failed submit, a field re-validates on `blur`, and its error clears as soon as the value is good.
- The error is a visible `<p role="alert">`, tied to its control by `aria-describedby`, with `aria-invalid="true"` on the control. Not a browser bubble.

The admin product editor keeps its continuous parse — the autosave gate depends on it — and the same `FieldErrors` map feeds both the per-field lines and the sidebar summary. The raw `path: message` dump is removed.

---

## 5. Surfaces

### 5.1 Checkout

`checkout-form.tsx` parses `placeOrderInputSchema` before calling `place()`.

| Input | Type | Rule |
|---|---|---|
| Ім'я | text | trimmed, 2–120 |
| Телефон | tel | `/^\+380\d{9}$/` |
| Email | email | `z.email()`, optional; an empty string is not an error |
| Відділення або адреса | text | trimmed, 4–300 |
| Доставка | radio | `deliveryMethodSchema`, one always selected |

The server can still reject a payload the client accepted — a race, or a rule the client build predates. When `/api/orders` answers 400 with issue paths, those paths merge into the same `FieldErrors` map, so a server complaint lands on the field it is about instead of the generic banner. `PRICE_CHANGED` and `STOCK_INSUFFICIENT` keep their existing banner treatment; they are not field errors.

### 5.2 Cart quantity

`cart-line.tsx` validates the draft against `cartQuantitySchema` (integer, 1 to `CART_MAX_QUANTITY`). On failure the bad draft stays visible with an error line beneath it, instead of snapping back to the old number with no explanation. A valid change commits as it does today.

### 5.3 Admin sign-in

The password is an environment value of arbitrary shape, so there is no length or character rule to enforce beyond non-empty. The defect here is the response branch:

```
401 -> "That password does not match."
429 -> "Too many attempts. Try again in {seconds} seconds."   (new; read from retry-after)
500 -> "The editor is not configured."
```

Today every non-401 renders the 500 text, which tells a locked-out editor to go check their environment file.

### 5.4 Admin product editor

Per-field errors from `productDraftInputSchema`, covering every input type in the form:

| Input | Type | Rule |
|---|---|---|
| Slug | text | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 3–96 |
| SKU (per variant) | text | `^[A-Z0-9-]+$`, 4–32, unique across variants |
| Name uk / en | text | `localizedStringSchema` |
| Type, metal, fineness, coating, gender | select | enum |
| Metal colours | checkbox group | at least one |
| Tags | checkbox group | enum array |
| priceUah, compareAtPriceUah | number | positive integer kopiyky; the old price must be strictly above the current one |
| weightGrams, averageWeightGrams, shippingWeightGrams | number | positive |
| Dimensions length / width / height | number | positive |
| madeToOrderDays | number | integer 1–120 |
| Stone caratTotal, count | number | positive; count is an integer |
| Stone colour, cut | text | at most 40 |
| Certificate lab, number | select + text | enum; 3–40 |
| Engraving maxChars, priceUah | number | integer 1–60; integer at or above 0 |
| Engraving fonts | list | at least one non-empty entry |
| SEO title, description | text | `localizedTextSchema` |
| Description, care notes, about collection | Lexical | `lexicalDocSchema` |

Number inputs currently store `Number(event.target.value)` directly, so a cleared or malformed field writes `NaN` into the draft and the resulting Zod message ("expected number") describes the symptom rather than the cause. `numberFromInput` centralises the conversion: empty becomes `undefined`, unparseable becomes `undefined`, and the schema's own optional/required rule decides what that means.

---

## 6. Money

Prices stay integer kopiyky end to end, per the project rule. The admin inputs already hold kopiyky directly and this work does not introduce a UAH-decimal entry field. `numberFromInput` returns a number unchanged; it never rounds, scales, or parses a decimal separator.

---

## 7. Testing

Test first, per the working agreement.

**`packages/shared-types`** — `field-errors.spec.ts`:
- nested object paths and array indices produce the expected keys
- first issue per path wins when a field has two
- a `superRefine` with an explicit `path` lands on that field
- a root-level `superRefine` issue collects under `''`

Run: `pnpm --filter @art-mento/shared-types test`

**`apps/web`** (vitest) — one spec per surface:
- an invalid submit renders the error text, sets `aria-invalid`, and does **not** call the network
- correcting the field clears the error
- a valid submit sends exactly one request with the expected payload
- checkout: a server 400 carrying issue paths renders those as field errors
- cart: a quantity of `0`, `11`, and `abc` each render an error and leave the draft visible
- sign-in: 401, 429, and 500 each render their own message

Run: `pnpm --filter @art-mento/web test`

**Types:** `pnpm --filter @art-mento/api exec tsc --noEmit` plus the web type-check after every edit batch, since vitest does not type check.

**Manual:** drive the running app in a browser — submit checkout with a malformed phone, confirm the message, then complete a real order.

---

## 8. Out of scope

- Localising the admin editor. It stays English.
- Replacing the form state layer with `react-hook-form`. The product editor's autosave model would have to be rewritten for no validation gain.
- Any change to the API's own validation. The server already parses these schemas at its edge; this work makes the client agree with it, not replace it.
- Accounts or sign-up for the admin editor. It remains one shared password.
