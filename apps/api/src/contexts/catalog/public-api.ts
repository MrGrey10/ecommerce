import { Injectable } from '@nestjs/common';
import {
  ContentPublicApi,
  type CartCatalogLine,
  type SnapshotLine,
} from '../content/public-api';
import { InventoryPublicApi } from '../inventory/public-api';

export interface PricedLine extends CartCatalogLine {
  available: number;
  isMadeToOrder: boolean;
}

export interface SnapshotPricedLine extends SnapshotLine {
  available: number;
  isMadeToOrder: boolean;
}

@Injectable()
export class CatalogPublicApi {
  constructor(
    private readonly content: ContentPublicApi,
    private readonly inventory: InventoryPublicApi,
  ) {}

  async pricedLines(skus: string[]): Promise<PricedLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const lines = await this.content.findCartLines(skus);

    if (lines.length === 0) {
      return [];
    }

    const stock = await this.inventory.getAvailability(
      lines.map((line) => line.sku),
    );

    return lines.map((line) => {
      const item = stock.find((entry) => entry.sku === line.sku);

      return {
        ...line,
        available: item?.available ?? 0,
        isMadeToOrder: item?.isMadeToOrder ?? line.madeToOrderDays !== null,
      };
    });
  }

  async snapshotLines(skus: string[]): Promise<SnapshotPricedLine[]> {
    if (skus.length === 0) {
      return [];
    }

    const lines = await this.content.findSnapshotLines(skus);

    if (lines.length === 0) {
      return [];
    }

    const stock = await this.inventory.getAvailability(
      lines.map((line) => line.sku),
    );

    return lines.map((line) => {
      const item = stock.find((entry) => entry.sku === line.sku);

      return {
        ...line,
        available: item?.available ?? 0,
        isMadeToOrder: item?.isMadeToOrder ?? false,
      };
    });
  }
}
