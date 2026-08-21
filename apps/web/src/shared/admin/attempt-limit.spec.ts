import { describe, expect, it } from 'vitest';
import { AttemptLimit } from './attempt-limit';

describe('AttemptLimit', () => {
  const limitAt = (now: () => number, over?: { maxKeys?: number; maxTotal?: number }) =>
    new AttemptLimit({ maxAttempts: 3, windowSeconds: 900, now, ...over });

  it('allows attempts up to the cap', () => {
    const limit = limitAt(() => 0);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(limit.check('1.2.3.4').allowed).toBe(true);
      limit.recordFailure('1.2.3.4');
    }

    expect(limit.check('1.2.3.4').allowed).toBe(false);
  });

  it('reports how long the caller must wait', () => {
    let clock = 1_000_000;
    const limit = limitAt(() => clock);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      limit.recordFailure('1.2.3.4');
    }

    clock += 300_000;
    const blocked = limit.check('1.2.3.4');

    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(600);
  });

  it('forgets attempts once the window passes', () => {
    let clock = 0;
    const limit = limitAt(() => clock);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      limit.recordFailure('1.2.3.4');
    }

    clock += 900_001;

    expect(limit.check('1.2.3.4').allowed).toBe(true);
  });

  it('counts each caller separately', () => {
    const limit = limitAt(() => 0);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      limit.recordFailure('1.2.3.4');
    }

    expect(limit.check('5.6.7.8').allowed).toBe(true);
  });

  it('clears the count when the caller finally succeeds', () => {
    const limit = limitAt(() => 0);
    limit.recordFailure('1.2.3.4');
    limit.recordFailure('1.2.3.4');
    limit.reset('1.2.3.4');

    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(limit.check('1.2.3.4').allowed).toBe(true);
      limit.recordFailure('1.2.3.4');
    }
  });

  it('stops counting new callers once the table is full, instead of growing forever', () => {
    const limit = limitAt(() => 0, { maxKeys: 10 });

    for (let caller = 0; caller < 5000; caller += 1) {
      limit.recordFailure(`10.0.0.${caller}`);
    }

    expect(limit.size).toBeLessThanOrEqual(10);
  });

  it('blocks everyone once total failures in the window pass the ceiling', () => {
    const limit = limitAt(() => 0, { maxKeys: 1000, maxTotal: 12 });

    for (let caller = 0; caller < 12; caller += 1) {
      limit.recordFailure(`10.0.0.${caller}`);
    }

    expect(limit.check('192.168.1.1').allowed).toBe(false);
  });

  it('lets everyone back in once the window passes', () => {
    let clock = 0;
    const limit = limitAt(() => clock, { maxKeys: 1000, maxTotal: 12 });

    for (let caller = 0; caller < 12; caller += 1) {
      limit.recordFailure(`10.0.0.${caller}`);
    }

    clock += 900_001;

    expect(limit.check('192.168.1.1').allowed).toBe(true);
  });
});
