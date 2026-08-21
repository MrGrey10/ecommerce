import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type {
  ProductRepository,
  ProductRepositoryFactory,
} from '../../domain/repositories/product.repository';
import { TypeOrmProductRepository } from './product.repository';

@Injectable()
export class TypeOrmProductRepositoryFactory implements ProductRepositoryFactory<EntityManager> {
  forScope(manager: EntityManager): ProductRepository {
    return new TypeOrmProductRepository(manager);
  }
}
