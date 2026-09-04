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
