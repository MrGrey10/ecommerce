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
