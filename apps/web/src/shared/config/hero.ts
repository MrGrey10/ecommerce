export interface HeroMedia {
  kind: 'video' | 'image';
  src: string;
  poster?: string;
}

export interface HeroSlide {
  id: string;
  media: HeroMedia;
  ctaHref: string;
}

export const HERO_HOLD_MS = 7000;

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'craft',
    media: { kind: 'image', src: '/hero/craft.jpg' },
    ctaHref: '/shop?type=ring',
  },
  {
    id: 'stones',
    media: { kind: 'image', src: '/hero/stones.jpg' },
    ctaHref: '/shop?type=pendant',
  },
  {
    id: 'engraving',
    media: { kind: 'image', src: '/hero/engraving.jpg' },
    ctaHref: '/guides/engraving',
  },
];

export const heroCopyKey = (slide: HeroSlide, field: 'kicker' | 'headline' | 'cta'): string =>
  `home.slides.${slide.id}.${field}`;
