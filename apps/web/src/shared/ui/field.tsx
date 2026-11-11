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
