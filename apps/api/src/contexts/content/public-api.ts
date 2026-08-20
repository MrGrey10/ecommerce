import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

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
}
