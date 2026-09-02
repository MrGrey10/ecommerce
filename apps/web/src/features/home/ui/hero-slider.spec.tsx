import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ProductListItem } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import messages from '../../../../messages/uk.json';
import { HeroSlider } from './hero-slider';

const item = (slug: string): ProductListItem => ({
  id: slug,
  slug,
  name: { uk: `Каблучка ${slug}`, en: `Ring ${slug}` },
  type: 'ring',
  metal: 'gold',
  fineness: '585',
  fromPriceUah: 100000,
  tags: [],
  card: { assetId: slug, key: `media/${slug}.jpg`, alt: { uk: `Фото ${slug}`, en: `Photo ${slug}` } },
  defaultSku: `${slug}-SKU`,
});

const renderHero = (slides = [item('a'), item('b')]) =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <HeroSlider slides={slides} locale="uk" />
    </NextIntlClientProvider>,
  );

describe('HeroSlider', () => {
  it('leads with the headline', () => {
    renderHero();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(messages.home.heroTitle);
  });

  it('sends the shopper to the catalogue', () => {
    renderHero();

    expect(screen.getByRole('link', { name: messages.home.heroCta })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop',
    );
  });

  it('shows a photo for every slide', () => {
    renderHero();

    expect(screen.getAllByRole('img')).toHaveLength(2);
  });

  it('links each slide to its product', () => {
    renderHero();

    expect(screen.getByRole('link', { name: /Каблучка a/ })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/product/a/a-SKU',
    );
  });

  it('still renders the headline when there are no photos to show', () => {
    renderHero([]);

    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });
});
