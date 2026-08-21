'use client';

interface Focal {
  x: number;
  y: number;
}

interface Props {
  src: string;
  alt: string;
  focal: Focal | undefined;
  onChange: (focal: Focal | undefined) => void;
}

const STEP = 0.05;

const clamp = (value: number): number =>
  Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;

const percent = (value: number): string => `${value * 100}%`;

export function FocalPicker({ src, alt, focal, onChange }: Props) {
  const shown = focal ?? { x: 0.5, y: 0.5 };

  const pick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();

    onChange({
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    });
  };

  const nudge = (dx: number, dy: number) =>
    onChange({ x: clamp(shown.x + dx), y: clamp(shown.y + dy) });

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const move = moves[event.key];

    if (move) {
      event.preventDefault();
      nudge(move[0], move[1]);
    }
  };

  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-label="Focal point"
        onClick={pick}
        onKeyDown={onKeyDown}
        className="relative block aspect-[3/4] w-full overflow-hidden rounded-sm bg-sand-100"
        style={{ backgroundImage: `url(${src})`, backgroundSize: 'cover' }}
      >
        <span className="sr-only">{alt}</span>
        <span
          data-testid="focal-marker"
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink-900/70"
          style={{ left: percent(shown.x), top: percent(shown.y) }}
        />
      </button>
      <button
        type="button"
        onClick={() => onChange(undefined)}
        className="type-micro rounded-sm border border-ink-300 px-2 py-1 hover:border-ink-900"
      >
        Centre
      </button>
    </div>
  );
}
