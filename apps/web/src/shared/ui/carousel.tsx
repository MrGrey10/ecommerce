'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

type EmblaOptions = NonNullable<Parameters<typeof useEmblaCarousel>[0]>;

interface CarouselState {
  viewportRef: ReturnType<typeof useEmblaCarousel>[0];
  scrollPrev: () => void;
  scrollNext: () => void;
  scrollTo: (index: number) => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
  selected: number;
  slideCount: number;
}

const CarouselContext = createContext<CarouselState | null>(null);

const useCarousel = (): CarouselState => {
  const context = useContext(CarouselContext);

  if (!context) {
    throw new Error('carousel parts must be rendered inside <Carousel>');
  }

  return context;
};

export function Carousel({
  options,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { options?: EmblaOptions; children: ReactNode }) {
  const [viewportRef, embla] = useEmblaCarousel({ align: 'start', ...options });
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [selected, setSelected] = useState(0);
  const [slideCount, setSlideCount] = useState(0);

  useEffect(() => {
    if (!embla) {
      return;
    }

    const sync = () => {
      setCanScrollPrev(embla.canScrollPrev());
      setCanScrollNext(embla.canScrollNext());
      setSelected(embla.selectedScrollSnap());
      setSlideCount(embla.scrollSnapList().length);
    };

    sync();
    embla.on('select', sync).on('reInit', sync);

    return () => {
      embla.off('select', sync).off('reInit', sync);
    };
  }, [embla]);

  const scrollPrev = useCallback(() => embla?.scrollPrev(), [embla]);
  const scrollNext = useCallback(() => embla?.scrollNext(), [embla]);
  const scrollTo = useCallback((index: number) => embla?.scrollTo(index), [embla]);

  return (
    <CarouselContext.Provider
      value={{
        viewportRef,
        scrollPrev,
        scrollNext,
        scrollTo,
        canScrollPrev,
        canScrollNext,
        selected,
        slideCount,
      }}
    >
      <div className={cn('relative', className)} {...props}>
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

export function CarouselViewport({ className, children }: ComponentProps<'div'>) {
  const { viewportRef } = useCarousel();

  return (
    <div ref={viewportRef} className={cn('overflow-hidden', className)}>
      <div className="flex touch-pan-y">{children}</div>
    </div>
  );
}

export function CarouselSlide({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('min-w-0 shrink-0 grow-0 basis-full', className)} {...props} />;
}

export function CarouselPrevious({
  className,
  label,
  ...props
}: ComponentProps<'button'> & { label: string }) {
  const { scrollPrev, canScrollPrev } = useCarousel();

  return (
    <button
      type="button"
      aria-label={label}
      disabled={!canScrollPrev}
      onClick={scrollPrev}
      className={cn(
        'flex size-11 items-center justify-center rounded-sm border border-ink-300 bg-paper text-ink-900 transition-colors hover:border-ink-900 disabled:opacity-40 disabled:hover:border-ink-300',
        className,
      )}
      {...props}
    >
      <ChevronLeft aria-hidden className="size-5" />
    </button>
  );
}

export function CarouselNext({
  className,
  label,
  ...props
}: ComponentProps<'button'> & { label: string }) {
  const { scrollNext, canScrollNext } = useCarousel();

  return (
    <button
      type="button"
      aria-label={label}
      disabled={!canScrollNext}
      onClick={scrollNext}
      className={cn(
        'flex size-11 items-center justify-center rounded-sm border border-ink-300 bg-paper text-ink-900 transition-colors hover:border-ink-900 disabled:opacity-40 disabled:hover:border-ink-300',
        className,
      )}
      {...props}
    >
      <ChevronRight aria-hidden className="size-5" />
    </button>
  );
}

export function CarouselThumb({
  index,
  label,
  className,
  children,
}: ComponentProps<'button'> & { index: number; label: string }) {
  const { scrollTo, selected } = useCarousel();

  return (
    <button
      type="button"
      aria-label={label}
      aria-current={index === selected}
      onClick={() => scrollTo(index)}
      className={cn(
        'relative block size-20 overflow-hidden rounded-sm border bg-sand-100 transition-colors',
        index === selected ? 'border-ink-900' : 'border-transparent hover:border-ink-300',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function CarouselDots({
  className,
  label,
}: ComponentProps<'div'> & { label: (index: number) => string }) {
  const { slideCount, selected, scrollTo } = useCarousel();

  if (slideCount < 2) {
    return null;
  }

  return (
    <div className={cn('flex items-center gap-2', className)}>
      {Array.from({ length: slideCount }, (_, index) => (
        <button
          key={index}
          type="button"
          aria-label={label(index)}
          aria-current={index === selected}
          onClick={() => scrollTo(index)}
          className={cn(
            'h-px w-8 transition-colors',
            index === selected ? 'bg-ink-900' : 'bg-ink-300',
          )}
        />
      ))}
    </div>
  );
}
