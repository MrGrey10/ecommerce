import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../messages/uk.json';
import { StubPage, stubMetadata } from './stub-page';

const renderPage = () =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <StubPage locale="uk" copyKey="page.guides.ringSize" href="/guides/ring-size" />
    </NextIntlClientProvider>,
  );

describe('StubPage', () => {
  it('shows the title as the only first-level heading', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      messages.page.guides.ringSize.title,
    );
  });

  it('shows the intro copy', () => {
    renderPage();

    expect(screen.getByText(messages.page.guides.ringSize.intro)).toBeTruthy();
  });

  it('places the page in the breadcrumb chain', () => {
    renderPage();

    expect(screen.getByRole('link', { name: messages.nav.home })).toBeTruthy();
    expect(screen.getByText(messages.page.guides.ringSize.label).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});

describe('stubMetadata', () => {
  it('keeps a stub out of the index but lets crawlers follow it', () => {
    const metadata = stubMetadata({ title: 'Розмір каблучки', description: 'Готуємо' });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it('carries the title and the description', () => {
    const metadata = stubMetadata({ title: 'Розмір каблучки', description: 'Готуємо' });

    expect(metadata.title).toBe('Розмір каблучки');
    expect(metadata.description).toBe('Готуємо');
  });
});
