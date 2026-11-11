import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';
import messages from '../../../messages/en.json';
import { useFieldValidation } from './use-field-validation';

const schema = z.object({
  customerName: z.string().trim().min(1).max(120),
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
