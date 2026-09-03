import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../messages/uk.json';
import { CATEGORY_SLUG } from '@/shared/config/navigation';
import { CategoryMenu } from './category-menu';

const renderMenu = () =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <CategoryMenu locale="uk" />
    </NextIntlClientProvider>,
  );

const trigger = () => screen.getByRole('button', { name: messages.nav.catalog });

describe('CategoryMenu', () => {
  it('keeps the panel closed until it is asked for', () => {
    renderMenu();

    expect(screen.queryByRole('link', { name: messages.menu.type.ring })).toBeNull();
  });

  it('opens the panel and links every product type under the current locale', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(trigger());

    for (const [type, label] of Object.entries(messages.menu.type)) {
      expect(screen.getByRole('link', { name: label })).toHaveProperty(
        'href',
        `http://localhost:3000/uk/shop/${CATEGORY_SLUG[type as keyof typeof CATEGORY_SLUG]}`,
      );
    }
  });

  it('links the whole catalogue and the outlet', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(trigger());

    expect(screen.getByRole('link', { name: messages.menu.all })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop',
    );
    expect(screen.getByRole('link', { name: messages.nav.outlet })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop?tag=outlet',
    );
  });

  it('closes on Escape and hands focus back to the trigger', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(trigger());
    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: messages.menu.type.ring })).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger());
  });
});
