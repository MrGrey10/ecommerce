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

  const showServerIssues = useCallback((serverIssues: FieldIssues) => {
    setAttempted(true);
    setIssues(serverIssues);
  }, []);

  const reset = useCallback(() => {
    setAttempted(false);
    setIssues({});
  }, []);

  return {
    errorFor: messageFor,
    rootError: messageFor(ROOT_FIELD),
    validate,
    blur,
    showServerIssues,
    reset,
  };
}
