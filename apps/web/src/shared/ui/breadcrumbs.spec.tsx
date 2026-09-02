import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../messages/uk.json';
import { Breadcrumbs } from './breadcrumbs';

const renderTrail = () =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <Breadcrumbs
        locale="uk"
        items={[
          { label: messages.nav.catalog, href: '/shop' },
          { label: 'Каблучка Times', href: '/product/times/AM-RING-W-16' },
        ]}
      />
    </NextIntlClientProvider>,
  );

describe('Breadcrumbs', () => {
  it('starts the chain at the home page', () => {
    renderTrail();

    expect(screen.getByRole('link', { name: messages.nav.home })).toHaveProperty(
      'href',
      'http://localhost:3000/uk',
    );
  });

  it('links every step except the current page', () => {
    renderTrail();

    expect(screen.getByRole('link', { name: messages.nav.catalog })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop',
    );
    expect(screen.queryByRole('link', { name: 'Каблучка Times' })).toBeNull();
  });

  it('marks the current page for screen readers', () => {
    renderTrail();

    expect(screen.getByText('Каблучка Times').getAttribute('aria-current')).toBe('page');
  });

  it('publishes the same chain as structured data', () => {
    const { container } = renderTrail();
    const script = container.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(script?.textContent ?? '{}');

    expect(data['@type']).toBe('BreadcrumbList');
    expect(data.itemListElement.map((item: { name: string }) => item.name)).toEqual([
      messages.nav.home,
      messages.nav.catalog,
      'Каблучка Times',
    ]);
    expect(data.itemListElement.map((item: { position: number }) => item.position)).toEqual([
      1, 2, 3,
    ]);
    expect(data.itemListElement.at(-1).item).toBe('/uk/product/times/AM-RING-W-16');
  });
});
