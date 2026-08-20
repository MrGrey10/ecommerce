import type { ProductDraftInput } from '@art-mento/shared-types';
import { Product } from '../../../domain/entities/product.aggregate';
import { ProductEntity } from '../product.entity';
import { ProductVariantEntity } from '../product-variant.entity';
import { ProductStoneEntity } from '../product-stone.entity';
import { ProductImageEntity } from '../product-image.entity';

const toNumber = (
  value: string | number | null | undefined,
): number | undefined => {
  if (value === null || value === undefined) {
    return undefined;
  }

  return typeof value === 'number' ? value : Number(value);
};

const toDecimalString = (value: number | undefined): string | null =>
  value === undefined ? null : String(value);

export class ProductMapper {
  static toEntity(product: Product): ProductEntity {
    const props = product.toProps();
    const entity = new ProductEntity();

    entity.id = product.id;
    entity.slug = props.slug;
    entity.status = product.status;
    entity.name = props.name;
    entity.description = props.description ?? null;
    entity.aboutCollection = props.aboutCollection ?? null;
    entity.careNotes = props.careNotes ?? null;
    entity.type = props.type;
    entity.subtype = props.subtype ?? null;
    entity.collectionId = props.collectionId ?? null;
    entity.gender = props.gender ?? null;
    entity.metal = props.metal;
    entity.metalColors = props.metalColors;
    entity.fineness = props.fineness;
    entity.coating = props.coating ?? null;
    entity.hasAssayMark = props.hasAssayMark;
    entity.averageWeightGrams = String(props.averageWeightGrams);
    entity.dimensionsMm = props.dimensionsMm ?? null;
    entity.shippingWeightGrams = String(props.shippingWeightGrams);
    entity.engraving = props.engraving ?? null;
    entity.madeToOrderDays = props.madeToOrderDays ?? null;
    entity.tags = props.tags;
    entity.seo = props.seo ?? null;
    entity.relatedProductIds = props.relatedProductIds;
    entity.publishedAt = product.publishedAt ?? null;
    entity.publishedHash = product.publishedHash;

    return entity;
  }

  static toVariantEntities(product: Product): ProductVariantEntity[] {
    return product.toProps().variants.map((variant, index) => {
      const entity = new ProductVariantEntity();

      entity.productId = product.id;
      entity.sku = variant.sku;
      entity.metalColor = variant.metalColor;
      entity.size = variant.size ?? null;
      entity.caratTotal = toDecimalString(variant.caratTotal);
      entity.priceUah = variant.priceUah;
      entity.compareAtPriceUah = variant.compareAtPriceUah ?? null;
      entity.weightGrams = toDecimalString(variant.weightGrams);
      entity.order = variant.order ?? index;

      return entity;
    });
  }

  static toStoneEntities(product: Product): ProductStoneEntity[] {
    return product.toProps().stones.map((stone, index) => {
      const entity = new ProductStoneEntity();

      entity.productId = product.id;
      entity.kind = stone.kind;
      entity.color = stone.color ?? null;
      entity.caratTotal = toDecimalString(stone.caratTotal);
      entity.count = stone.count ?? null;
      entity.cut = stone.cut ?? null;
      entity.origin = stone.origin ?? null;
      entity.certificate = stone.certificate ?? null;
      entity.order = index;

      return entity;
    });
  }

  static toImageEntities(product: Product): ProductImageEntity[] {
    return product.toProps().images.map((image, index) => {
      const entity = new ProductImageEntity();

      entity.productId = product.id;
      entity.assetId = image.assetId;
      entity.alt = image.alt;
      entity.focal = image.focal ?? null;
      entity.order = image.order ?? index;

      return entity;
    });
  }

  static toDomain(
    entity: ProductEntity,
    variants: ProductVariantEntity[],
    stones: ProductStoneEntity[],
    images: ProductImageEntity[],
  ): Product {
    const props: ProductDraftInput = {
      slug: entity.slug,
      name: entity.name,
      description: entity.description ?? undefined,
      aboutCollection: entity.aboutCollection ?? undefined,
      careNotes: entity.careNotes ?? undefined,
      type: entity.type,
      subtype: entity.subtype ?? undefined,
      collectionId: entity.collectionId ?? undefined,
      gender: entity.gender ?? undefined,
      metal: entity.metal,
      metalColors: entity.metalColors,
      fineness: entity.fineness,
      coating: entity.coating ?? undefined,
      hasAssayMark: entity.hasAssayMark,
      stones: stones.map((stone) => ({
        kind: stone.kind as ProductDraftInput['stones'][number]['kind'],
        color: stone.color ?? undefined,
        caratTotal: toNumber(stone.caratTotal),
        count: stone.count ?? undefined,
        cut: stone.cut ?? undefined,
        origin: (stone.origin ??
          undefined) as ProductDraftInput['stones'][number]['origin'],
        certificate: (stone.certificate ??
          undefined) as ProductDraftInput['stones'][number]['certificate'],
      })),
      averageWeightGrams: toNumber(entity.averageWeightGrams)!,
      dimensionsMm: entity.dimensionsMm ?? undefined,
      shippingWeightGrams: toNumber(entity.shippingWeightGrams)!,
      images: images
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((image) => ({
          assetId: image.assetId,
          alt: image.alt,
          focal: image.focal ?? undefined,
          order: image.order,
        })),
      engraving: (entity.engraving ??
        undefined) as ProductDraftInput['engraving'],
      madeToOrderDays: entity.madeToOrderDays ?? undefined,
      variants: variants
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((variant) => ({
          sku: variant.sku,
          metalColor: variant.metalColor,
          size: variant.size ?? undefined,
          caratTotal: toNumber(variant.caratTotal),
          priceUah: variant.priceUah,
          compareAtPriceUah: variant.compareAtPriceUah ?? undefined,
          weightGrams: toNumber(variant.weightGrams),
          order: variant.order,
        })),
      tags: entity.tags as ProductDraftInput['tags'],
      seo: (entity.seo ?? undefined) as ProductDraftInput['seo'],
      relatedProductIds: entity.relatedProductIds,
    };

    return Product.restore({
      id: entity.id,
      status: entity.status,
      publishedAt: entity.publishedAt,
      publishedHash: entity.publishedHash,
      props,
    });
  }
}
