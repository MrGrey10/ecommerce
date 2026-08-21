import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FocalPicker } from './focal-picker';

type Focal = { x: number; y: number } | undefined;

function Harness({ initial }: { initial?: Focal }) {
  const [focal, setFocal] = useState<Focal>(initial);

  return (
    <>
      <FocalPicker src="/media/a1.jpg" alt="Ring" focal={focal} onChange={setFocal} />
      <output>{JSON.stringify(focal ?? null)}</output>
    </>
  );
}

const written = () => JSON.parse(screen.getByRole('status').textContent ?? 'null') as Focal;

const clickAt = (fraction: { x: number; y: number }) => {
  const target = screen.getByRole('button', { name: /focal point/i });
  target.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200, height: 400 }) as DOMRect;

  fireEvent.click(target, {
    clientX: fraction.x * 200,
    clientY: fraction.y * 400,
  });
};

describe('FocalPicker', () => {
  it('sits at the centre until told otherwise', () => {
    render(<Harness />);

    expect(written()).toBeNull();
    expect(screen.getByTestId('focal-marker').style.left).toBe('50%');
  });

  it('takes the focal point from where the editor clicked', () => {
    render(<Harness />);

    clickAt({ x: 0.25, y: 0.75 });

    expect(written()).toEqual({ x: 0.25, y: 0.75 });
  });

  it('keeps the value inside the picture', () => {
    render(<Harness />);

    clickAt({ x: 1.4, y: -0.3 });

    const value = written();
    expect(value!.x).toBeLessThanOrEqual(1);
    expect(value!.y).toBeGreaterThanOrEqual(0);
  });

  it('rounds to two decimals, so the payload stays small', () => {
    render(<Harness />);

    clickAt({ x: 0.3333, y: 0.6666 });

    expect(written()).toEqual({ x: 0.33, y: 0.67 });
  });

  it('shows the marker where the stored focal point is', () => {
    render(<Harness initial={{ x: 0.2, y: 0.8 }} />);

    const marker = screen.getByTestId('focal-marker');
    expect(marker.style.left).toBe('20%');
    expect(marker.style.top).toBe('80%');
  });

  it('recentres back to nothing when reset', async () => {
    render(<Harness initial={{ x: 0.2, y: 0.8 }} />);

    await userEvent.click(screen.getByRole('button', { name: /centre/i }));

    expect(written()).toBeNull();
  });

  it('can be moved from the keyboard, for anyone not using a mouse', async () => {
    render(<Harness initial={{ x: 0.5, y: 0.5 }} />);

    screen.getByRole('button', { name: /focal point/i }).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');

    expect(written()).toEqual({ x: 0.55, y: 0.55 });
  });

  it('does not report a change when nothing moved', () => {
    const onChange = vi.fn();
    render(
      <FocalPicker src="/media/a1.jpg" alt="Ring" focal={{ x: 0.5, y: 0.5 }} onChange={onChange} />,
    );

    expect(onChange).not.toHaveBeenCalled();
  });
});
