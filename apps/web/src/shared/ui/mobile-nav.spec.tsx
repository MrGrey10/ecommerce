import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../messages/uk.json';
import { MobileNav } from './mobile-nav';

const renderNav = () =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <MobileNav locale="uk" />
    </NextIntlClientProvider>,
  );

const trigger = () => screen.getByRole('button', { name: messages.nav.menu });

describe('MobileNav', () => {
  it('hides the navigation until the menu button is pressed', () => {
    renderNav();

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens a labelled dialog holding the catalogue and the guides', async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(trigger());

    const dialog = screen.getByRole('dialog', { name: messages.nav.menu });

    expect(dialog).toBeTruthy();
    expect(screen.getByRole('link', { name: messages.menu.type.ring })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop?type=ring',
    );
    expect(screen.getByRole('link', { name: messages.page.guides.label })).toBeTruthy();
  });

  it('closes when a destination is chosen', async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(trigger());
    await user.click(screen.getByRole('link', { name: messages.menu.type.ring }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(trigger());
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
