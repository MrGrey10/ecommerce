import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type {
  LocalizedString,
  ProductDocument,
  ProductListItem,
  StoneKind,
} from '@art-mento/shared-types';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';

interface ListRow {
  id: string;
  slug: string;
  name: LocalizedString;
  type: ProductListItem['type'];
  subtype: string | null;
  metal: ProductListItem['metal'];
  metal_colors: ProductListItem['metalColors'];
  fineness: ProductListItem['fineness'];
  stone_kinds: StoneKind[] | null;
  stone_colors: string[] | null;
  sizes: string[] | null;
  collection_slug: string | null;
  collection_name: LocalizedString | null;
  tags: string[];
  from_price_uah: number;
  compare_at_from_price_uah: number | null;
  default_sku: string;
  card_asset_id: string | null;
  card_key: string | null;
  card_lqip: string | null;
  card_alt: LocalizedString | null;
}

interface DetailRow {
  id: string;
  slug: string;
  status: ProductDocument['status'];
  name: LocalizedString;
  description: ProductDocument['description'];
  about_collection: ProductDocument['aboutCollection'];
  care_notes: ProductDocument['careNotes'];
  type: string;
  subtype: string | null;
  collection_id: string | null;
  gender: string | null;
  metal: ProductDocument['metal'];
  metal_colors: ProductDocument['metalColors'];
  fineness: ProductDocument['fineness'];
  coating: string | null;
  has_assay_mark: boolean;
  average_weight_grams: string;
  dimensions_mm: ProductDocument['dimensionsMm'];
  shipping_weight_grams: string;
  engraving: ProductDocument['engraving'];
  made_to_order_days: number | null;
  tags: string[];
  seo: ProductDocument['seo'];
  related_product_ids: string[];
  published_at: Date | null;
  updated_at: Date;
  variants: ProductDocument['variants'] | null;
  images: ProductDocument['images'] | null;
  stones: ProductDocument['stones'] | null;
}

const LIST_SQL = `
  SELECT p.id, p.slug, p.name, p.type, p.subtype, p.metal, p.metal_colors,
         p.fineness, p.tags,
         facets.stone_kinds,
         facets.stone_colors,
         sizes.sizes,
         c.slug AS collection_slug,
         c.name AS collection_name,
         cheapest.price_uah AS from_price_uah,
         cheapest.compare_at_price_uah AS compare_at_from_price_uah,
         cheapest.sku AS default_sku,
         card.asset_id AS card_asset_id,
         asset.key AS card_key,
         asset.lqip AS card_lqip,
         card.alt AS card_alt
  FROM content.product p
  JOIN LATERAL (
    SELECT v.sku, v.price_uah, v.compare_at_price_uah
    FROM content.product_variant v
    WHERE v.product_id = p.id
    ORDER BY v.price_uah ASC, v.order ASC
    LIMIT 1
  ) cheapest ON TRUE
  LEFT JOIN LATERAL (
    SELECT i.asset_id, i.alt
    FROM content.product_image i
    WHERE i.product_id = p.id
    ORDER BY i.order ASC
    LIMIT 1
  ) card ON TRUE
  LEFT JOIN content.media_asset asset ON asset.id = card.asset_id
  LEFT JOIN content.collection c ON c.id = p.collection_id
  LEFT JOIN LATERAL (
    SELECT array_agg(DISTINCT s.kind) AS stone_kinds,
           array_remove(array_agg(DISTINCT s.color), NULL) AS stone_colors
    FROM content.product_stone s
    WHERE s.product_id = p.id AND s.kind <> 'none'
  ) facets ON TRUE
  LEFT JOIN LATERAL (
    SELECT array_remove(array_agg(DISTINCT v.size), NULL) AS sizes
    FROM content.product_variant v
    WHERE v.product_id = p.id
  ) sizes ON TRUE
  WHERE p.status = 'published'
  ORDER BY p.published_at DESC NULLS LAST
`;

const DETAIL_SQL = `
  SELECT p.*,
         COALESCE(v.variants, '[]'::json) AS variants,
         COALESCE(i.images, '[]'::json) AS images,
         COALESCE(s.stones, '[]'::json) AS stones
  FROM content.product p
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
      'sku', v.sku, 'metalColor', v.metal_color, 'size', v.size,
      'caratTotal', v.carat_total::float, 'priceUah', v.price_uah,
      'compareAtPriceUah', v.compare_at_price_uah, 'weightGrams', v.weight_grams::float,
      'order', v.order
    ) ORDER BY v.order ASC) AS variants
    FROM content.product_variant v WHERE v.product_id = p.id
  ) v ON TRUE
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
      'assetId', i.asset_id, 'alt', i.alt, 'focal', i.focal, 'order', i.order,
      'key', a.key, 'lqip', a.lqip, 'width', a.width, 'height', a.height
    ) ORDER BY i.order ASC) AS images
    FROM content.product_image i
    JOIN content.media_asset a ON a.id = i.asset_id
    WHERE i.product_id = p.id
  ) i ON TRUE
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
      'kind', s.kind, 'color', s.color, 'caratTotal', s.carat_total::float,
      'count', s.count, 'cut', s.cut, 'origin', s.origin, 'certificate', s.certificate
    ) ORDER BY s.order ASC) AS stones
    FROM content.product_stone s WHERE s.product_id = p.id
  ) s ON TRUE
`;

interface AdminListRow {
  id: string;
  slug: string;
  status: string;
  name: LocalizedString;
  variant_count: number;
  from_price_uah: number | null;
  to_price_uah: number | null;
  updated_at: Date;
  published_at: Date | null;
}

interface RevisionRow {
  id: string;
  created_at: Date;
  snapshot: Record<string, unknown> & { tags?: string[]; status?: string };
}

const ADMIN_LIST_SQL = `
  SELECT p.id, p.slug, p.status, p.name, p.updated_at, p.published_at,
         COALESCE(v.variant_count, 0)::int AS variant_count,
         v.from_price_uah,
         v.to_price_uah
  FROM content.product p
  LEFT JOIN LATERAL (
    SELECT count(*) AS variant_count,
           min(price_uah)::int AS from_price_uah,
           max(price_uah)::int AS to_price_uah
    FROM content.product_variant v WHERE v.product_id = p.id
  ) v ON TRUE
`;

export interface AdminProductListItem {
  id: string;
  slug: string;
  status: string;
  name: LocalizedString;
  variantCount: number;
  fromPriceUah: number | null;
  toPriceUah: number | null;
  updatedAt: Date;
  publishedAt: Date | null;
}

export interface AdminRevision {
  id: string;
  createdAt: Date;
  status?: string;
  tags: string[];
}

@Injectable()
export class ProductReadQuery {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listPublished(): Promise<ProductListItem[]> {
    const rows = await this.dataSource.query<ListRow[]>(LIST_SQL);

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      type: row.type,
      subtype: row.subtype ?? undefined,
      metal: row.metal,
      metalColors: row.metal_colors,
      fineness: row.fineness,
      stoneKinds: row.stone_kinds ?? [],
      stoneColors: row.stone_colors ?? [],
      sizes: row.sizes ?? [],
      collection:
        row.collection_slug && row.collection_name
          ? { slug: row.collection_slug, name: row.collection_name }
          : undefined,
      fromPriceUah: Number(row.from_price_uah),
      compareAtFromPriceUah: row.compare_at_from_price_uah
        ? Number(row.compare_at_from_price_uah)
        : undefined,
      tags: row.tags,
      defaultSku: row.default_sku,
      card:
        row.card_asset_id && row.card_key
          ? {
              assetId: row.card_asset_id,
              key: row.card_key,
              lqip: row.card_lqip ?? undefined,
              alt: row.card_alt ?? { uk: '', en: '' },
            }
          : null,
    }));
  }

  async findPublishedBySlug(slug: string): Promise<ProductDocument> {
    const rows = await this.dataSource.query<DetailRow[]>(
      `${DETAIL_SQL} WHERE p.slug = $1 AND p.status = 'published'`,
      [slug],
    );

    if (rows.length === 0) {
      throw new ProductNotFoundError(slug);
    }

    return this.toDetail(rows[0]);
  }

  async listForAdmin(filter: {
    status?: string;
    search?: string;
  }): Promise<AdminProductListItem[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`p.status = $${params.length}`);
    }

    if (filter.search) {
      params.push(`%${filter.search.toLowerCase()}%`);
      conditions.push(
        `(lower(p.slug) LIKE $${params.length} OR lower(p.name->>'uk') LIKE $${params.length} OR lower(p.name->>'en') LIKE $${params.length})`,
      );
    }

    const where =
      conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query<AdminListRow[]>(
      `${ADMIN_LIST_SQL}${where} ORDER BY p.updated_at DESC LIMIT 200`,
      params,
    );

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      status: row.status,
      name: row.name,
      variantCount: row.variant_count,
      fromPriceUah:
        row.from_price_uah === null ? null : Number(row.from_price_uah),
      toPriceUah: row.to_price_uah === null ? null : Number(row.to_price_uah),
      updatedAt: row.updated_at,
      publishedAt: row.published_at,
    }));
  }

  async listRevisions(productId: string): Promise<AdminRevision[]> {
    const rows = await this.dataSource.query<RevisionRow[]>(
      `SELECT id, created_at, snapshot FROM content.product_revision
       WHERE product_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50`,
      [productId],
    );

    return rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      status: row.snapshot.status,
      tags: row.snapshot.tags ?? [],
    }));
  }

  async findAnyById(id: string): Promise<ProductDocument> {
    const rows = await this.dataSource.query<DetailRow[]>(
      `${DETAIL_SQL} WHERE p.id = $1`,
      [id],
    );

    if (rows.length === 0) {
      throw new ProductNotFoundError(id);
    }

    return this.toDetail(rows[0]);
  }

  private toDetail(row: DetailRow): ProductDocument {
    return {
      id: row.id,
      slug: row.slug,
      status: row.status,
      name: row.name,
      description: row.description,
      aboutCollection: row.about_collection,
      careNotes: row.care_notes,
      type: row.type,
      subtype: row.subtype,
      collectionId: row.collection_id,
      gender: row.gender,
      metal: row.metal,
      metalColors: row.metal_colors,
      fineness: row.fineness,
      coating: row.coating,
      hasAssayMark: row.has_assay_mark,
      averageWeightGrams: Number(row.average_weight_grams),
      dimensionsMm: row.dimensions_mm,
      shippingWeightGrams: Number(row.shipping_weight_grams),
      engraving: row.engraving,
      madeToOrderDays: row.made_to_order_days,
      tags: row.tags,
      seo: row.seo,
      relatedProductIds: row.related_product_ids,
      publishedAt: row.published_at?.toISOString() ?? null,
      updatedAt: row.updated_at.toISOString(),
      variants: row.variants ?? [],
      images: row.images ?? [],
      stones: row.stones ?? [],
    };
  }
}
