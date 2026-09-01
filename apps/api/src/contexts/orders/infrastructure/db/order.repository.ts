import type { EntityManager } from 'typeorm';
import { OrderNumber } from '../../domain/value-objects/order-number.vo';
import type { Order } from '../../domain/entities/order.aggregate';
import type {
  OrderRepository,
  OrderRepositoryFactory,
} from '../../domain/repositories/order.repository';
import { OrderEntity } from './order.entity';
import { OrderLineEntity } from './order-line.entity';
import { OrderEventEntity } from './order-event.entity';
import { toAggregate, toEntity, toLineEntities } from './mappers/order.mapper';

class TypeOrmOrderRepository implements OrderRepository {
  constructor(private readonly manager: EntityManager) {}

  async save(order: Order): Promise<void> {
    await this.manager.getRepository(OrderEntity).save(toEntity(order));
    await this.manager
      .getRepository(OrderLineEntity)
      .delete({ orderId: order.id });
    await this.manager
      .getRepository(OrderLineEntity)
      .save(toLineEntities(order));

    const transitions = order.transitions.splice(0, order.transitions.length);

    for (const move of transitions) {
      const event = new OrderEventEntity();
      event.orderId = order.id;
      event.fromStatus = move.from;
      event.toStatus = move.to;
      event.actor = move.actor;
      event.reason = move.reason;

      await this.manager.getRepository(OrderEventEntity).save(event);
    }
  }

  async findById(id: string): Promise<Order | null> {
    const entity = await this.manager.getRepository(OrderEntity).findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });

    return entity ? await this.hydrate(entity) : null;
  }

  async findByIdempotencyKey(key: string): Promise<Order | null> {
    const entity = await this.manager
      .getRepository(OrderEntity)
      .findOneBy({ idempotencyKey: key });

    return entity ? await this.hydrate(entity) : null;
  }

  async nextNumber(year: number): Promise<string> {
    const rows = await this.manager.query<{ last: number }[]>(
      `INSERT INTO orders.order_number_seq (year, last)
       VALUES ($1, 1)
       ON CONFLICT (year) DO UPDATE SET last = orders.order_number_seq.last + 1
       RETURNING last`,
      [year],
    );

    return OrderNumber.forYear(year, rows[0].last).value;
  }

  async findExpired(now: Date, limit: number): Promise<string[]> {
    const rows = await this.manager.query<{ id: string }[]>(
      `SELECT id FROM orders."order"
       WHERE status = 'pending' AND reserved_until < $1
       ORDER BY reserved_until
       LIMIT $2`,
      [now, limit],
    );

    return rows.map((row) => row.id);
  }

  private async hydrate(entity: OrderEntity): Promise<Order> {
    const lines = await this.manager
      .getRepository(OrderLineEntity)
      .findBy({ orderId: entity.id });

    return toAggregate(entity, lines);
  }
}

export class TypeOrmOrderRepositoryFactory implements OrderRepositoryFactory<EntityManager> {
  forScope(scope: EntityManager): OrderRepository {
    return new TypeOrmOrderRepository(scope);
  }
}
