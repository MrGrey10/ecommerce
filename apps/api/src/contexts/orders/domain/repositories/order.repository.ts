import type { Order } from '../entities/order.aggregate';

export interface OrderRepository {
  save(order: Order): Promise<void>;
  findById(id: string): Promise<Order | null>;
  findByIdempotencyKey(key: string): Promise<Order | null>;
  nextNumber(year: number): Promise<string>;
  findExpired(now: Date, limit: number): Promise<string[]>;
}

export interface OrderRepositoryFactory<TScope = unknown> {
  forScope(scope: TScope): OrderRepository;
}

export const ORDER_REPOSITORIES = Symbol('ORDER_REPOSITORIES');
