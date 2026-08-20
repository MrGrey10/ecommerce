import {
  productDraftInputSchema,
  publishProductInputSchema,
  type ProductDraftInput,
  type ProductStatus,
} from '@art-mento/shared-types';
import { createHash } from 'node:crypto';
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
  publishedHash?: string | null;
  props: ProductDraftInput;
}

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
};

const contentHash = (props: ProductDraftInput): string => {
  const normalized = productDraftInputSchema.parse(props);

  return createHash('sha256').update(stableStringify(normalized)).digest('hex');
};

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
    private publishedHashValue: string | null,
  ) {
    super(id);
  }

  static draft(input: ProductDraftInput): Product {
    const props = parseOrThrow(productDraftInputSchema.safeParse(input));

    return new Product(newUuid(), props, 'draft', null, null);
  }

  static restore({
    id,
    status,
    publishedAt,
    publishedHash,
    props,
  }: RestoreProductProps): Product {
    return new Product(
      id,
      props,
      status,
      publishedAt ?? null,
      publishedHash ?? null,
    );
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

  get publishedHash(): string | null {
    return this.publishedHashValue;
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

    const hash = contentHash(this.props);

    if (this.state === 'published' && this.publishedHashValue === hash) {
      return;
    }

    this.state = 'published';
    this.publishedAtValue = this.publishedAtValue ?? new Date();
    this.publishedHashValue = hash;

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
  }

  restoreFromArchive(): void {
    if (this.state !== 'archived') {
      return;
    }

    this.state = 'draft';
  }

  snapshot(): ProductDraftInput & { status: ProductStatus } {
    return { ...this.props, status: this.state };
  }

  toProps(): ProductDraftInput {
    return this.props;
  }
}
