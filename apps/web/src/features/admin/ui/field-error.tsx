import type { FieldErrors } from '@art-mento/shared-types';

const errorId = (path: string) => `${path}-error`;

export const errorProps = (errors: FieldErrors, path: string) => ({
  'aria-invalid': errors[path] ? ('true' as const) : undefined,
  'aria-describedby': errors[path] ? errorId(path) : undefined,
});

export function FieldError({ errors, path }: { errors: FieldErrors; path: string }) {
  return errors[path] ? (
    <span id={errorId(path)} role="alert" className="mt-1 block text-sm text-sale">
      {errors[path]}
    </span>
  ) : null;
}
