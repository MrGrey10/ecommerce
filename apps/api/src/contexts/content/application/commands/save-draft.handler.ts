import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { Product } from '../../domain/entities/product.aggregate';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import {
  PRODUCT_REPOSITORIES,
  type ProductRepositoryFactory,
} from '../../domain/repositories/product.repository';
import { InventoryPublicApi } from '../../../inventory/public-api';

export interface SaveDraftCommand {
  productId?: string;
  input: ProductDraftInput;
  authorId?: string;
}

export interface SaveDraftResult {
  id: string;
  status: string;
}

@Injectable()
export class SaveDraftHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PRODUCT_REPOSITORIES)
    private readonly repositories: ProductRepositoryFactory<EntityManager>,
  ) {}

  async execute({
    productId,
    input,
  }: SaveDraftCommand): Promise<SaveDraftResult> {
    return this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);

      if (!productId) {
        const created = Product.draft(input);
        await repository.save(created);

        return { id: created.id, status: created.status };
      }

      const existing = await repository.findById(productId);

      if (!existing) {
        throw new ProductNotFoundError(productId);
      }

      const before = existing.toProps().variants.map((variant) => variant.sku);

      existing.update(input);
      await repository.save(existing);

      const after = new Set(
        existing.toProps().variants.map((variant) => variant.sku),
      );
      const removed = before.filter((sku) => !after.has(sku));

      await new InventoryPublicApi(manager).releaseStockItems(removed);

      return { id: existing.id, status: existing.status };
    });
  }
}
