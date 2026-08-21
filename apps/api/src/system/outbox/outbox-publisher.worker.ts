import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

interface PendingRow {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  attempts: number;
}

const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 20;
const BASE_BACKOFF_SECONDS = 5;
const DRAIN_INTERVAL_MS = 5000;
const DELIVERY_TIMEOUT_MS = 10000;
const CONTENT_PUBLISHED = 'content.published';

@Injectable()
export class OutboxPublisher {
  private readonly logger = new Logger(OutboxPublisher.name);
  private draining = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  @Interval(DRAIN_INTERVAL_MS)
  async tick(): Promise<void> {
    if (this.draining) {
      return;
    }

    this.draining = true;

    try {
      await this.drain();
    } catch (error) {
      this.logger.error(`outbox drain failed: ${String(error)}`);
    } finally {
      this.draining = false;
    }
  }

  async drain(): Promise<void> {
    const pending = await this.dataSource.query<PendingRow[]>(
      `SELECT id, name, payload, attempts
       FROM system.outbox
       WHERE sent_at IS NULL
         AND next_attempt_at <= now()
         AND attempts < $2
         AND name = $3
       ORDER BY created_at ASC
       LIMIT $1`,
      [BATCH_SIZE, MAX_ATTEMPTS, CONTENT_PUBLISHED],
    );

    for (const row of pending) {
      await this.deliver(row);
    }
  }

  private async deliver(row: PendingRow): Promise<void> {
    try {
      const response = await fetch(
        `${this.config.getOrThrow<string>('WEB_URL')}/api/revalidate`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${this.config.getOrThrow<string>('REVALIDATE_SECRET')}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            slug: row.payload.slug,
            skus: row.payload.skus,
          }),
          signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
        },
      );

      if (!response.ok) {
        await this.recordFailure(
          row,
          `revalidation answered ${response.status}`,
        );

        return;
      }

      await this.dataSource.query(
        'UPDATE system.outbox SET sent_at = now() WHERE id = $1',
        [row.id],
      );
    } catch (error) {
      await this.recordFailure(
        row,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private async recordFailure(row: PendingRow, reason: string): Promise<void> {
    const attempts = row.attempts + 1;
    const delaySeconds = BASE_BACKOFF_SECONDS * 2 ** attempts;

    if (attempts >= MAX_ATTEMPTS) {
      this.logger.error(
        `outbox ${row.id} (${row.name}) abandoned after ${attempts} attempts, last error: ${reason}. the storefront was not revalidated`,
      );
    } else {
      this.logger.warn(
        `outbox ${row.id} attempt ${attempts} failed: ${reason}`,
      );
    }

    await this.dataSource.query(
      `UPDATE system.outbox
       SET attempts = $2,
           last_error = $3,
           next_attempt_at = now() + make_interval(secs => $4)
       WHERE id = $1`,
      [row.id, attempts, reason, delaySeconds],
    );
  }
}
