import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ContentPublicApi } from '../content/public-api';
import { InventoryPublicApi } from '../inventory/public-api';
import { SkuNotInCatalogError } from './sku-not-in-catalog.error';

interface AvailabilityResponse {
  sku: string;
  available: number;
  priceUah: number;
  isMadeToOrder: boolean;
}

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly content: ContentPublicApi,
    private readonly inventory: InventoryPublicApi,
  ) {}

  @Get('availability')
  async availability(
    @Query('skus') skus?: string,
  ): Promise<AvailabilityResponse[]> {
    const requested = (skus ?? '')
      .split(',')
      .map((sku) => sku.trim())
      .filter((sku) => sku.length > 0);

    if (requested.length === 0) {
      throw new BadRequestException('skus is required');
    }

    const variants = await this.content.findVariants(requested);
    const missing = requested.filter(
      (sku) => !variants.some((variant) => variant.sku === sku),
    );

    if (missing.length > 0) {
      throw new SkuNotInCatalogError(missing);
    }

    const stock = await this.inventory.getAvailability(requested);

    return variants.map((variant) => {
      const item = stock.find((entry) => entry.sku === variant.sku);

      return {
        sku: variant.sku,
        available: item?.available ?? 0,
        priceUah: variant.priceUah,
        isMadeToOrder: item?.isMadeToOrder ?? variant.madeToOrderDays !== null,
      };
    });
  }
}
