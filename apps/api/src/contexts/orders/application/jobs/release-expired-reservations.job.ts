import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { OutboxService } from '../../../../system/outbox/outbox.service';
import {
  ORDER_REPOSITORIES,
  type OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';

const BATCH = 50;
const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class ReleaseExpiredReservationsJob {
  private readonly logger = new Logger(ReleaseExpiredReservationsJob.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ORDER_REPOSITORIES)
    private readonly repositories: OrderRepositoryFactory<EntityManager>,
  ) {}

  @Interval(SWEEP_INTERVAL_MS)
  async sweep(): Promise<void> {
    const cancelled = await this.run();

    if (cancelled > 0) {
      this.logger.log(`released ${cancelled} expired reservations`);
    }
  }

  async run(): Promise<number> {
    const now = new Date();
    const expired = await this.repositories
      .forScope(this.dataSource.manager)
      .findExpired(now, BATCH);

    let cancelled = 0;

    for (const id of expired) {
      await this.dataSource.transaction(async (manager) => {
        const repository = this.repositories.forScope(manager);
        const order = await repository.findById(id);

        if (!order) {
          return;
        }

        const props = order.toProps();

        if (
          props.status !== 'pending' ||
          props.reservedUntil.getTime() > now.getTime()
        ) {
          return;
        }

        await new InventoryPublicApi(manager).release(order.id);
        order.cancel('reservation expired', 'sweep');
        await repository.save(order);
        await new OutboxService(manager).add(order.pullEvents());

        cancelled += 1;
      });
    }

    return cancelled;
  }
}
