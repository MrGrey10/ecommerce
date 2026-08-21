import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { LocalizedString } from '@art-mento/shared-types';

export interface AdminAsset {
  id: string;
  key: string;
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number;
  lqip: string | null;
  alt: LocalizedString | null;
  ready: boolean;
  createdAt: string;
  referenceCount: number;
}

interface AssetRow {
  id: string;
  key: string;
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number;
  lqip: string | null;
  alt: LocalizedString | null;
  ready: boolean;
  created_at: Date;
  reference_count: string;
}

const REFERENCE_COUNT = `(
  SELECT count(*) FROM content.product_image pi WHERE pi.asset_id = a.id
) + (
  SELECT count(*) FROM content.collection c WHERE c.hero_asset_id = a.id
) + (
  SELECT count(*) FROM content.product p WHERE p.seo->>'ogAssetId' = a.id::text
) + (
  SELECT count(*) FROM content.product_stone s WHERE s.certificate->>'assetId' = a.id::text
)`;

@Injectable()
export class MediaReadQuery {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(limit = 200): Promise<AdminAsset[]> {
    const rows = await this.dataSource.query<AssetRow[]>(
      `SELECT a.id, a.key, a.mime, a.width, a.height, a.bytes, a.lqip, a.alt,
              a.ready, a.created_at, ${REFERENCE_COUNT} AS reference_count
       FROM content.media_asset a
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $1`,
      [limit],
    );

    return rows.map((row) => ({
      id: row.id,
      key: row.key,
      mime: row.mime,
      width: row.width,
      height: row.height,
      bytes: Number(row.bytes),
      lqip: row.lqip,
      alt: row.alt,
      ready: row.ready,
      createdAt: row.created_at.toISOString(),
      referenceCount: Number(row.reference_count),
    }));
  }

  async referenceCount(assetId: string): Promise<number> {
    const rows = await this.dataSource.query<{ reference_count: string }[]>(
      `SELECT ${REFERENCE_COUNT} AS reference_count
       FROM content.media_asset a WHERE a.id = $1`,
      [assetId],
    );

    return rows.length === 0 ? 0 : Number(rows[0].reference_count);
  }
}
