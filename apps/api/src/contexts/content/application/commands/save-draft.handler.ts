import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { Product } from '../../domain/entities/product.aggregate';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { TypeOrmProductRepository } from '../../infrastructure/db/product.repository';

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
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async execute({
    productId,
    input,
  }: SaveDraftCommand): Promise<SaveDraftResult> {
    return this.dataSource.transaction(async (manager) => {
      const repository = new TypeOrmProductRepository(manager);

      if (!productId) {
        const created = Product.draft(input);
        await repository.save(created);

        return { id: created.id, status: created.status };
      }

      const existing = await repository.findById(productId);

      if (!existing) {
        throw new ProductNotFoundError(productId);
      }

      existing.update(input);
      await repository.save(existing);

      return { id: existing.id, status: existing.status };
    });
  }
}
