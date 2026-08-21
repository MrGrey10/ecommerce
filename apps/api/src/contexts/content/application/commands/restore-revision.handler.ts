import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import {
  PRODUCT_REPOSITORIES,
  type ProductRepositoryFactory,
} from '../../domain/repositories/product.repository';

export interface RestoreRevisionCommand {
  productId: string;
  revisionId: string;
}

export interface RestoreRevisionResult {
  id: string;
  status: string;
  restoredFrom: string;
}

interface RevisionSnapshotRow {
  snapshot: ProductDraftInput & { status?: string };
}

@Injectable()
export class RestoreRevisionHandler {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PRODUCT_REPOSITORIES)
    private readonly repositories: ProductRepositoryFactory<EntityManager>,
  ) {}

  async execute({
    productId,
    revisionId,
  }: RestoreRevisionCommand): Promise<RestoreRevisionResult> {
    return this.dataSource.transaction(async (manager) => {
      const repository = this.repositories.forScope(manager);
      const product = await repository.findById(productId);

      if (!product) {
        throw new ProductNotFoundError(productId);
      }

      const rows = await manager.query<RevisionSnapshotRow[]>(
        `SELECT snapshot FROM content.product_revision
         WHERE id = $1 AND product_id = $2`,
        [revisionId, productId],
      );

      if (rows.length === 0) {
        throw new ProductNotFoundError(revisionId);
      }

      const snapshot: Record<string, unknown> = { ...rows[0].snapshot };
      delete snapshot.status;

      product.update(snapshot as unknown as ProductDraftInput);
      await repository.save(product);

      return {
        id: product.id,
        status: product.status,
        restoredFrom: revisionId,
      };
    });
  }
}
