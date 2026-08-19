import type { EntityManager } from 'typeorm';
import type { DomainEvent } from '../ddd/aggregate-root';

export class OutboxService {
  constructor(private readonly manager: EntityManager) {}

  async add(events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.manager.query(
        `INSERT INTO system.outbox (event_id, name, payload)
         VALUES ($1, $2, $3)
         ON CONFLICT (event_id) DO NOTHING`,
        [event.id, event.name, JSON.stringify(event.payload)],
      );
    }
  }
}
