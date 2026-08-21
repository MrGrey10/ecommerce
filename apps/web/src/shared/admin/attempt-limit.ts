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
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor({
    maxAttempts,
    windowSeconds,
    now = () => Date.now(),
  }: {
    maxAttempts: number;
    windowSeconds: number;
    now?: () => number;
  }) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowSeconds * 1000;
    this.now = now;
  }

  check(key: string): AttemptVerdict {
    const attempt = this.current(key);

    if (!attempt || attempt.count < this.maxAttempts) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const elapsed = this.now() - attempt.firstAt;

    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((this.windowMs - elapsed) / 1000),
    };
  }

  recordFailure(key: string): void {
    const attempt = this.current(key);

    if (!attempt) {
      this.attempts.set(key, { count: 1, firstAt: this.now() });

      return;
    }

    attempt.count += 1;
  }

  reset(key: string): void {
    this.attempts.delete(key);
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
}
