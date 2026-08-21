import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosave } from './autosave';

describe('Autosave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for the typing to stop before saving', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'draft', payload: 1 });
    autosave.schedule({ status: 'draft', payload: 2 });
    autosave.schedule({ status: 'draft', payload: 3 });

    expect(save).not.toHaveBeenCalled();

    vi.advanceTimersByTime(800);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(3);
  });

  it('never autosaves a published document', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'published', payload: 1 });
    vi.advanceTimersByTime(5000);

    expect(save).not.toHaveBeenCalled();
  });

  it('never autosaves an archived document either', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'archived', payload: 1 });
    vi.advanceTimersByTime(5000);

    expect(save).not.toHaveBeenCalled();
  });

  it('skips a payload identical to the one already saved', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'draft', payload: { a: 1 } });
    vi.advanceTimersByTime(800);
    autosave.schedule({ status: 'draft', payload: { a: 1 } });
    vi.advanceTimersByTime(800);

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves again once the payload really changes', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'draft', payload: { a: 1 } });
    vi.advanceTimersByTime(800);
    autosave.schedule({ status: 'draft', payload: { a: 2 } });
    vi.advanceTimersByTime(800);

    expect(save).toHaveBeenCalledTimes(2);
  });

  it('drops a pending save when cancelled, so unmounting is quiet', () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'draft', payload: 1 });
    autosave.cancel();
    vi.advanceTimersByTime(5000);

    expect(save).not.toHaveBeenCalled();
  });

  it('reports what happened to whoever is listening', async () => {
    const states: string[] = [];
    const save = vi.fn().mockResolvedValue({ ok: true });
    const autosave = new Autosave({
      save,
      delayMs: 800,
      onState: (state) => states.push(state),
    });

    autosave.schedule({ status: 'draft', payload: 1 });
    vi.advanceTimersByTime(800);
    await vi.runAllTimersAsync();

    expect(states).toEqual(['saving', 'saved']);
  });

  it('says so when a save fails', async () => {
    const states: string[] = [];
    const save = vi.fn().mockResolvedValue({ ok: false, message: 'nope' });
    const autosave = new Autosave({
      save,
      delayMs: 800,
      onState: (state) => states.push(state),
    });

    autosave.schedule({ status: 'draft', payload: 1 });
    await vi.runAllTimersAsync();

    expect(states).toEqual(['saving', 'failed']);
  });

  it('lets a failed payload be retried, rather than treating it as saved', async () => {
    const save = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, message: 'nope' })
      .mockResolvedValue({ ok: true });
    const autosave = new Autosave({ save, delayMs: 800 });

    autosave.schedule({ status: 'draft', payload: { a: 1 } });
    await vi.runAllTimersAsync();
    autosave.schedule({ status: 'draft', payload: { a: 1 } });
    await vi.runAllTimersAsync();

    expect(save).toHaveBeenCalledTimes(2);
  });
});
