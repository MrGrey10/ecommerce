import {
  productDraftInputSchema,
  publishProductInputSchema,
  type ProductDraftInput,
  type ProductStatus,
} from '@art-mento/shared-types';
import { AggregateRoot } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';
import { ContentPublishedEvent } from '../events/content-published.event';
import { DuplicateSkuError } from '../errors/duplicate-sku.error';
import { EmptyVariantListError } from '../errors/empty-variant-list.error';
import { InvalidContentError } from '../errors/invalid-content.error';
import { Sku } from '../value-objects/sku.vo';

export interface RestoreProductProps {
  id: string;
  status: ProductStatus;
  publishedAt?: Date | null;
  props: ProductDraftInput;
}

interface ParseFailure {
  success: false;
  error: { issues: { path: (string | number | symbol)[]; message: string }[] };
}

interface ParseSuccess<T> {
  success: true;
  data: T;
}

const parseOrThrow = <T>(result: ParseSuccess<T> | ParseFailure): T => {
  if (result.success) {
    return result.data;
  }

  const duplicate = result.error.issues.find((issue) =>
    issue.message.startsWith('duplicate sku'),
  );

  if (duplicate) {
    throw new DuplicateSkuError(
      duplicate.message.replace('duplicate sku ', ''),
    );
  }

  throw new InvalidContentError(
    result.error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    })),
  );
};

export class Product extends AggregateRoot {
  private constructor(
    id: string,
    private props: ProductDraftInput,
    private state: ProductStatus,
    private publishedAtValue: Date | null,
    private dirty: boolean,
  ) {
    super(id);
  }

  static draft(input: ProductDraftInput): Product {
    const props = parseOrThrow(productDraftInputSchema.safeParse(input));

    return new Product(newUuid(), props, 'draft', null, true);
  }

  static restore({
    id,
    status,
    publishedAt,
    props,
  }: RestoreProductProps): Product {
    return new Product(id, props, status, publishedAt ?? null, false);
  }

  get status(): ProductStatus {
    return this.state;
  }

  get slug(): string {
    return this.props.slug;
  }

  get publishedAt(): Date | undefined {
    return this.publishedAtValue ?? undefined;
  }

  get tags(): string[] {
    return this.props.tags;
  }

  get metalColors(): string[] {
    return this.props.metalColors;
  }

  get skus(): Sku[] {
    return this.props.variants.map((variant) => Sku.create(variant.sku));
  }

  update(input: ProductDraftInput): void {
    this.props = parseOrThrow(productDraftInputSchema.safeParse(input));
    this.dirty = true;
  }

  publish(): void {
    if (this.state === 'archived') {
      throw new InvalidContentError([
        {
          path: 'status',
          message: 'an archived product must be restored before publishing',
        },
      ]);
    }

    if (this.props.variants.length === 0) {
      throw new EmptyVariantListError(this.props.slug);
    }

    parseOrThrow(publishProductInputSchema.safeParse(this.props));

    if (this.state === 'published' && !this.dirty) {
      return;
    }

    this.state = 'published';
    this.publishedAtValue = this.publishedAtValue ?? new Date();
    this.dirty = false;

    this.raise(
      new ContentPublishedEvent({
        productId: this.id,
        slug: this.props.slug,
        skus: this.props.variants.map((variant) => variant.sku),
      }),
    );
  }

  archive(): void {
    this.state = 'archived';
    this.dirty = true;
  }

  restoreFromArchive(): void {
    if (this.state !== 'archived') {
      return;
    }

    this.state = 'draft';
    this.dirty = true;
  }

  snapshot(): ProductDraftInput & { status: ProductStatus } {
    return { ...this.props, status: this.state };
  }

  toProps(): ProductDraftInput {
    return this.props;
  }
}
