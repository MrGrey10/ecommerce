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
