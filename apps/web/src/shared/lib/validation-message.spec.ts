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
