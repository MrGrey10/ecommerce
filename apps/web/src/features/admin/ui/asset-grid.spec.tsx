import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AssetGrid, type GridAsset } from './asset-grid';

const asset = (over: Partial<GridAsset> = {}): GridAsset => ({
  id: 'a1',
  key: 'media/a1.jpg',
  mime: 'image/jpeg',
  width: 1200,
  height: 1600,
  bytes: 240_000,
  lqip: null,
  alt: { uk: 'Каблучка', en: 'Ring' },
  ready: true,
  createdAt: '2026-08-20T10:00:00.000Z',
  referenceCount: 0,
  ...over,
});

const noop = () => Promise.resolve({ ok: true });

describe('AssetGrid', () => {
  it('says the library is empty rather than showing a bare grid', () => {
    render(<AssetGrid assets={[]} onDelete={noop} onAltChange={noop} />);

    expect(screen.getByText(/no photos yet/i)).toBeDefined();
  });

  it('shows each asset with its dimensions', () => {
    render(
      <AssetGrid
        assets={[asset(), asset({ id: 'a2', key: 'media/a2.jpg', width: 800, height: 800 })]}
        onDelete={noop}
        onAltChange={noop}
      />,
    );

    expect(screen.getByText('1200×1600')).toBeDefined();
    expect(screen.getByText('800×800')).toBeDefined();
  });

  it('refuses to offer a delete for an asset in use, and says why', () => {
    render(
      <AssetGrid assets={[asset({ referenceCount: 2 })]} onDelete={noop} onAltChange={noop} />,
    );

    expect(
      screen.getByRole('button', { name: /delete/i }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByText(/used in 2 places/i)).toBeDefined();
  });

  it('deletes an unused asset once confirmed', async () => {
    const onDelete = vi.fn().mockResolvedValue({ ok: true });
    render(<AssetGrid assets={[asset()]} onDelete={onDelete} onAltChange={noop} />);

    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    await userEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    expect(onDelete).toHaveBeenCalledWith('a1');
  });

  it('lets a delete be called off', async () => {
    const onDelete = vi.fn();
    render(<AssetGrid assets={[asset()]} onDelete={onDelete} onAltChange={noop} />);

    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));

    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /delete/i })).toBeDefined();
  });

  it('reports a failed delete without dropping the tile', async () => {
    const onDelete = vi
      .fn()
      .mockResolvedValue({ ok: false, message: 'the bucket said no' });
    render(<AssetGrid assets={[asset()]} onDelete={onDelete} onAltChange={noop} />);

    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    await userEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(screen.getByText(/the bucket said no/i)).toBeDefined();
    });
  });

  it('saves alt text per locale', async () => {
    const onAltChange = vi.fn().mockResolvedValue({ ok: true });
    render(<AssetGrid assets={[asset()]} onDelete={noop} onAltChange={onAltChange} />);

    const uk = screen.getByLabelText(/alt, uk/i);
    await userEvent.clear(uk);
    await userEvent.type(uk, 'Перстень');
    await userEvent.click(screen.getByRole('button', { name: /save alt/i }));

    expect(onAltChange).toHaveBeenCalledWith('a1', {
      uk: 'Перстень',
      en: 'Ring',
    });
  });
});
