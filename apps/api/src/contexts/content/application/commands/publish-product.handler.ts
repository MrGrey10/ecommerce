import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryPublicApi } from '../../../inventory/public-api';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { TypeOrmProductRepository } from '../../infrastructure/db/product.repository';
import { OutboxService } from '../../../../system/outbox/outbox.service';

export interface PublishProductCommand {
  productId: string;
  onBeforeCommit?: () => void | Promise<void>;
}

export interface PublishProductResult {
  id: string;
  slug: string;
  skus: string[];
}

@Injectable()
export class PublishProductHandler {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async execute({
    productId,
    onBeforeCommit,
  }: PublishProductCommand): Promise<PublishProductResult> {
    return this.dataSource.transaction(async (manager) => {
      const repository = new TypeOrmProductRepository(manager);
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

      if (onBeforeCommit) {
        await onBeforeCommit();
      }

      return { id: product.id, slug: product.slug, skus };
    });
  }
}
