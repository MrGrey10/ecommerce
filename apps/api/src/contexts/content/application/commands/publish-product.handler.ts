import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import {
  PRODUCT_REPOSITORIES,
  type ProductRepositoryFactory,
} from '../../domain/repositories/product.repository';
import { OutboxService } from '../../../../system/outbox/outbox.service';

export interface PublishProductCommand {
  productId: string;
}

export interface PublishProductResult {
  id: string;
  slug: string;
  skus: string[];
}

@Injectable()
export class PublishProductHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PRODUCT_REPOSITORIES)
    private readonly repositories: ProductRepositoryFactory<EntityManager>,
  ) {}

  async execute({
    productId,
  }: PublishProductCommand): Promise<PublishProductResult> {
    return this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const product = await repository.findById(productId);

      if (!product) {
        throw new ProductNotFoundError(productId);
      }

      product.publish();
      await repository.save(product);

      const skus = product.toProps().variants.map((variant) => variant.sku);

      await new InventoryPublicApi(manager).ensureStockItems({
        skus,
        isMadeToOrder: product.toProps().madeToOrderDays !== undefined,
      });

      await new OutboxService(manager).add(product.pullEvents());

      return { id: product.id, slug: product.slug, skus };
    });
  }
}
