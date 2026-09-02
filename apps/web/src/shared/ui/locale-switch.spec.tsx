import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../messages/uk.json';
import { LocaleSwitch } from './locale-switch';

const path = vi.hoisted(() => ({ current: '/uk/shop', query: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => path.current,
  useSearchParams: () => new URLSearchParams(path.query),
}));

const renderSwitch = (locale: 'uk' | 'en' = 'uk') =>
  render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <LocaleSwitch locale={locale} />
    </NextIntlClientProvider>,
  );

describe('LocaleSwitch', () => {
  beforeEach(() => {
    path.current = '/uk/shop';
    path.query = '';
  });

  it('keeps the current path when it swaps the locale', () => {
    renderSwitch();

    expect(screen.getByRole('link', { name: /en/i })).toHaveProperty(
      'href',
      'http://localhost:3000/en/shop',
    );
  });

  it('keeps the query string', () => {
    path.query = 'type=ring';
    renderSwitch();

    expect(screen.getByRole('link', { name: /en/i })).toHaveProperty(
      'href',
      'http://localhost:3000/en/shop?type=ring',
    );
  });

  it('swaps a nested path', () => {
    path.current = '/uk/product/obruchka/AM-RING-W-16';
    renderSwitch();

    expect(screen.getByRole('link', { name: /en/i })).toHaveProperty(
      'href',
      'http://localhost:3000/en/product/obruchka/AM-RING-W-16',
    );
  });

  it('swaps the home page without leaving a trailing slash', () => {
    path.current = '/uk';
    renderSwitch();

    expect(screen.getByRole('link', { name: /en/i })).toHaveProperty(
      'href',
      'http://localhost:3000/en',
    );
  });

  it('points back to Ukrainian from the English side', () => {
    path.current = '/en/shop';
    renderSwitch('en');

    expect(screen.getByRole('link', { name: /uk/i })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop',
    );
  });
});
