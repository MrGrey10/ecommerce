import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import messages from '../../../../messages/uk.json';
import type { ProductImage } from '@/shared/api/content.types';
import { Gallery } from './gallery';

const image = (assetId: string): ProductImage =>
  ({
    assetId,
    key: `media/${assetId}.jpg`,
    alt: { uk: `Фото ${assetId}`, en: `Photo ${assetId}` },
    focal: { x: 0.5, y: 0.5 },
    order: 0,
  }) as ProductImage;

const renderGallery = (images: ProductImage[]) =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <Gallery images={images} locale="uk" name="Каблучка" />
    </NextIntlClientProvider>,
  );

describe('Gallery', () => {
  it('holds the frame when a product has no photo yet', () => {
    const { container } = renderGallery([]);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a single photo without any controls', () => {
    renderGallery([image('one')]);

    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: messages.gallery.next })).toBeNull();
  });

  it('gives every photo a slide', () => {
    renderGallery([image('one'), image('two'), image('three')]);

    expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(3);
  });

  it('offers arrows once there is more than one photo', () => {
    renderGallery([image('one'), image('two')]);

    expect(screen.getByRole('button', { name: messages.gallery.previous })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.gallery.next })).toBeTruthy();
  });

  it('offers a thumbnail per photo', () => {
    renderGallery([image('one'), image('two'), image('three')]);

    expect(screen.getAllByRole('button', { name: /^Фото/ })).toHaveLength(3);
  });

  it('describes each photo with its own alt text', () => {
    renderGallery([image('one'), image('two')]);

    expect(screen.getAllByAltText('Фото one').length).toBeGreaterThan(0);
    expect(screen.getAllByAltText('Фото two').length).toBeGreaterThan(0);
  });
});
