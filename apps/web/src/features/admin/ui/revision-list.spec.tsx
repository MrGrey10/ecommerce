import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RevisionList } from './revision-list';

const revision = (id: string, createdAt: string, status = 'draft') => ({
  id,
  createdAt,
  status,
  tags: [],
});

describe('RevisionList', () => {
  it('renders nothing when a product has no history', () => {
    const { container } = render(
      <RevisionList revisions={[]} onRestore={vi.fn()} />,
    );

    expect(container.textContent).toBe('');
  });

  it('offers a restore for every revision', () => {
    render(
      <RevisionList
        revisions={[
          revision('r1', '2026-08-20T10:00:00.000Z'),
          revision('r2', '2026-08-19T10:00:00.000Z', 'published'),
        ]}
        onRestore={vi.fn()}
      />,
    );

    expect(screen.getAllByRole('button', { name: /restore/i })).toHaveLength(2);
  });

  it('restores the revision whose button was pressed', async () => {
    const onRestore = vi.fn().mockResolvedValue({ ok: true });
    render(
      <RevisionList
        revisions={[
          revision('r1', '2026-08-20T10:00:00.000Z'),
          revision('r2', '2026-08-19T10:00:00.000Z'),
        ]}
        onRestore={onRestore}
      />,
    );

    await userEvent.click(screen.getAllByRole('button', { name: /restore/i })[1]);

    expect(onRestore).toHaveBeenCalledWith('r2');
  });

  it('says so when a restore fails, and leaves the buttons usable', async () => {
    const onRestore = vi
      .fn()
      .mockResolvedValue({ ok: false, message: 'that revision is gone' });
    render(
      <RevisionList
        revisions={[revision('r1', '2026-08-20T10:00:00.000Z')]}
        onRestore={onRestore}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /restore/i }));

    await waitFor(() => {
      expect(screen.getByText(/that revision is gone/i)).toBeDefined();
    });
    expect(
      screen.getByRole('button', { name: /restore/i }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('asks for confirmation only once per press, disabling the row while it runs', async () => {
    let release: (value: { ok: boolean }) => void = () => undefined;
    const onRestore = vi.fn(
      () => new Promise<{ ok: boolean }>((resolve) => (release = resolve)),
    );
    render(
      <RevisionList
        revisions={[revision('r1', '2026-08-20T10:00:00.000Z')]}
        onRestore={onRestore}
      />,
    );

    const button = screen.getByRole('button', { name: /restore/i });
    await userEvent.click(button);
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(true));
    await userEvent.click(button);

    expect(onRestore).toHaveBeenCalledTimes(1);

    release({ ok: true });
  });
});
