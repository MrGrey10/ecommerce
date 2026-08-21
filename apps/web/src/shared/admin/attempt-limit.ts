interface Attempt {
  count: number;
  firstAt: number;
}

export interface AttemptVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class AttemptLimit {
  private readonly attempts = new Map<string, Attempt>();
  private readonly maxAttempts: number;
  private readonly maxKeys: number;
  private readonly maxTotal: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private total = 0;
  private totalSince: number;

  constructor({
    maxAttempts,
    windowSeconds,
    maxKeys = 10_000,
    maxTotal = 200,
    now = () => Date.now(),
  }: {
    maxAttempts: number;
    windowSeconds: number;
    maxKeys?: number;
    maxTotal?: number;
    now?: () => number;
  }) {
    this.maxAttempts = maxAttempts;
    this.maxKeys = maxKeys;
    this.maxTotal = maxTotal;
    this.windowMs = windowSeconds * 1000;
    this.now = now;
    this.totalSince = now();
  }

  get size(): number {
    return this.attempts.size;
  }

  check(key: string): AttemptVerdict {
    const flooded = this.floodVerdict();

    if (flooded) {
      return flooded;
    }

    const attempt = this.current(key);

    if (!attempt || attempt.count < this.maxAttempts) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    return this.blockedFor(attempt.firstAt);
  }

  recordFailure(key: string): void {
    this.countTowardsFlood();

    const attempt = this.current(key);

    if (attempt) {
      attempt.count += 1;

      return;
    }

    this.prune();

    if (this.attempts.size >= this.maxKeys) {
      return;
    }

    this.attempts.set(key, { count: 1, firstAt: this.now() });
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }

  private floodVerdict(): AttemptVerdict | null {
    if (this.now() - this.totalSince > this.windowMs) {
      this.total = 0;
      this.totalSince = this.now();

      return null;
    }

    return this.total >= this.maxTotal ? this.blockedFor(this.totalSince) : null;
  }

  private countTowardsFlood(): void {
    if (this.now() - this.totalSince > this.windowMs) {
      this.total = 0;
      this.totalSince = this.now();
    }

    this.total += 1;
  }

  private blockedFor(since: number): AttemptVerdict {
    const elapsed = this.now() - since;

    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((this.windowMs - elapsed) / 1000)),
    };
  }

  private current(key: string): Attempt | undefined {
    const attempt = this.attempts.get(key);

    if (!attempt) {
      return undefined;
    }

    if (this.now() - attempt.firstAt > this.windowMs) {
      this.attempts.delete(key);

      return undefined;
    }

    return attempt;
  }

  private prune(): void {
    if (this.attempts.size < this.maxKeys) {
      return;
    }

    for (const [key, attempt] of this.attempts) {
      if (this.now() - attempt.firstAt > this.windowMs) {
        this.attempts.delete(key);
      }
    }
  }
}
