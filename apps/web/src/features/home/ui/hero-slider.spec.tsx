import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/uk.json';
import type { HeroSlide } from '@/shared/config/hero';
import { HeroSlider } from './hero-slider';

const reducedMotion = vi.hoisted(() => ({ current: false }));

vi.mock('@/shared/lib/reduced-motion', () => ({
  usePrefersReducedMotion: () => reducedMotion.current,
}));

const IMAGE_SLIDE: HeroSlide = {
  id: 'craft',
  media: { kind: 'image', src: '/hero/craft.jpg' },
  ctaHref: '/shop?type=ring',
};

const VIDEO_SLIDE: HeroSlide = {
  id: 'stones',
  media: { kind: 'video', src: '/hero/stones.mp4', poster: '/hero/stones.jpg' },
  ctaHref: '/shop?type=pendant',
};

const renderHero = (slides: HeroSlide[] = [IMAGE_SLIDE, VIDEO_SLIDE]) =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <HeroSlider slides={slides} locale="uk" />
    </NextIntlClientProvider>,
  );

describe('HeroSlider', () => {
  beforeEach(() => {
    reducedMotion.current = false;
  });

  it('leads with the first slide headline as the page heading', () => {
    renderHero();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      messages.home.slides.craft.headline,
    );
  });

  it('writes the kicker and the call to action of each slide', () => {
    renderHero();

    expect(screen.getByText(messages.home.slides.craft.kicker)).toBeTruthy();
    expect(screen.getByRole('link', { name: messages.home.slides.craft.cta })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop?type=ring',
    );
  });

  it('plays a video slide as video, muted and inline', () => {
    const { container } = renderHero();
    const video = container.querySelector('video');

    expect(video).toBeTruthy();
    expect(video?.muted).toBe(true);
    expect(video?.hasAttribute('playsinline')).toBe(true);
    expect(video?.getAttribute('poster')).toBe('/hero/stones.jpg');
  });

  it('shows the poster instead of the film when motion is not wanted', () => {
    reducedMotion.current = true;
    const { container } = renderHero();

    expect(container.querySelector('video')).toBeNull();

    const sources = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));

    expect(sources.some((src) => src?.includes('stones'))).toBe(true);
  });

  it('offers arrows and one dot per slide', () => {
    renderHero();

    expect(screen.getByRole('button', { name: messages.home.heroPrevious })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.home.heroNext })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Слайд \d$/ })).toHaveLength(2);
  });

  it('moves to the slide whose dot is pressed', async () => {
    const user = userEvent.setup();
    renderHero();

    await user.click(screen.getByRole('button', { name: 'Слайд 2' }));

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      messages.home.slides.stones.headline,
    );
  });

  it('hides the controls when there is only one slide', () => {
    renderHero([IMAGE_SLIDE]);

    expect(screen.queryByRole('button', { name: messages.home.heroNext })).toBeNull();
  });
});
