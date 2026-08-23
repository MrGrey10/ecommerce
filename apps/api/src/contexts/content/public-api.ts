import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { LocalizedString } from '@art-mento/shared-types';

interface VariantRow {
  sku: string;
  product_id: string;
  price_uah: number;
  made_to_order_days: number | null;
}

export interface VariantPrice {
  sku: string;
  productId: string;
  priceUah: number;
  madeToOrderDays: number | null;
}

interface CartLineRow {
  sku: string;
  slug: string;
  name: LocalizedString;
  metal_color: 'white' | 'yellow' | 'red';
  size: string | null;
  price_uah: number;
  made_to_order_days: number | null;
  image_key: string | null;
  image_lqip: string | null;
  image_alt: LocalizedString | null;
}

export interface CartCatalogLine {
  sku: string;
  slug: string;
  name: LocalizedString;
  metalColor: 'white' | 'yellow' | 'red';
  size: string | null;
  priceUah: number;
  madeToOrderDays: number | null;
  image: { key: string; lqip: string | null; alt: LocalizedString } | null;
}

export interface SnapshotStone {
  kind: string;
  color: string | null;
  caratTotal: number | null;
  count: number | null;
  cut: string | null;
  origin: string | null;
  certificate: unknown;
}

export interface SnapshotLine {
  sku: string;
  slug: string;
  name: LocalizedString;
  metal: string;
  metalColor: 'white' | 'yellow' | 'red';
  size: string | null;
  fineness: string;
  hasAssayMark: boolean;
  weightGrams: number | null;
  priceUah: number;
  stones: SnapshotStone[];
}

interface SnapshotRow {
  sku: string;
  slug: string;
  name: LocalizedString;
  metal: string;
  metal_color: 'white' | 'yellow' | 'red';
  size: string | null;
  fineness: string;
  has_assay_mark: boolean;
  weight_grams: string | null;
  price_uah: number;
  stones: SnapshotStone[] | null;
}

@Injectable()
export class ContentPublicApi {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findVariants(skus: string[]): Promise<VariantPrice[]> {
    if (skus.length === 0) {
      return [];
    }

    const rows = await this.dataSource.query<VariantRow[]>(
      `SELECT v.sku, v.product_id, v.price_uah, p.made_to_order_days
       FROM content.product_variant v
       JOIN content.product p ON p.id = v.product_id
       WHERE v.sku = ANY($1) AND p.status = 'published'`,
      [skus],
    );

    return rows.map((row) => ({
      sku: row.sku,
      productId: row.product_id,
      priceUah: Number(row.price_uah),
      madeToOrderDays: row.made_to_order_days,
    }));
  }

  async findCartLines(skus: string[]): Promise<CartCatalogLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const rows = await this.dataSource.query<CartLineRow[]>(
      `SELECT v.sku, p.slug, p.name, v.metal_color, v.size, v.price_uah,
              p.made_to_order_days, a.key AS image_key, a.lqip AS image_lqip,
              i.alt AS image_alt
       FROM content.product_variant v
       JOIN content.product p ON p.id = v.product_id
       LEFT JOIN LATERAL (
         SELECT pi.asset_id, pi.alt
         FROM content.product_image pi
         WHERE pi.product_id = p.id
         ORDER BY pi.order ASC
         LIMIT 1
       ) i ON TRUE
       LEFT JOIN content.media_asset a ON a.id = i.asset_id
       WHERE v.sku = ANY($1) AND p.status = 'published'`,
      [skus],
    );

    return rows.map((row) => ({
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      metalColor: row.metal_color,
      size: row.size,
      priceUah: Number(row.price_uah),
      madeToOrderDays: row.made_to_order_days,
      image:
        row.image_key === null
          ? null
          : {
              key: row.image_key,
              lqip: row.image_lqip,
              alt: row.image_alt ?? { uk: '', en: '' },
            },
    }));
  }

  async findSnapshotLines(skus: string[]): Promise<SnapshotLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const rows = await this.dataSource.query<SnapshotRow[]>(
      `SELECT v.sku, p.slug, p.name, p.metal, v.metal_color, v.size, p.fineness,
              p.has_assay_mark, v.weight_grams, v.price_uah,
              (
                SELECT jsonb_agg(jsonb_build_object(
                  'kind', s.kind, 'color', s.color, 'caratTotal', s.carat_total,
                  'count', s.count, 'cut', s.cut, 'origin', s.origin,
                  'certificate', s.certificate
                ) ORDER BY s.order)
                FROM content.product_stone s
                WHERE s.product_id = p.id
              ) AS stones
       FROM content.product_variant v
       JOIN content.product p ON p.id = v.product_id
       WHERE v.sku = ANY($1) AND p.status = 'published'`,
      [skus],
    );

    return rows.map((row) => ({
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      metal: row.metal,
      metalColor: row.metal_color,
      size: row.size,
      fineness: row.fineness,
      hasAssayMark: row.has_assay_mark,
      weightGrams: row.weight_grams === null ? null : Number(row.weight_grams),
      priceUah: Number(row.price_uah),
      stones: (row.stones ?? []).map((stone) => ({
        ...stone,
        caratTotal: stone.caratTotal === null ? null : Number(stone.caratTotal),
      })),
    }));
  }
}
