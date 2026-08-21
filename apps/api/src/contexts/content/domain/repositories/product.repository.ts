import type { Product } from '../entities/product.aggregate';

export interface ProductRepository {
  save(product: Product): Promise<void>;
  findById(id: string): Promise<Product | null>;
  findBySlug(slug: string): Promise<Product | null>;
  listPublishedSlugs(): Promise<string[]>;
}

export interface ProductRepositoryFactory<TScope = unknown> {
  forScope(scope: TScope): ProductRepository;
}

export const PRODUCT_REPOSITORIES = Symbol('PRODUCT_REPOSITORIES');
