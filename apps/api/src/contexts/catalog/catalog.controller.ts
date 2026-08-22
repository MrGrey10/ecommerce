import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { CatalogPublicApi } from './public-api';
import { SkuNotInCatalogError } from '../../system/errors/sku-not-in-catalog.error';

interface AvailabilityResponse {
  sku: string;
  available: number;
  priceUah: number;
  isMadeToOrder: boolean;
}

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogPublicApi) {}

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

    const lines = await this.catalog.pricedLines(requested);
    const missing = requested.filter(
      (sku) => !lines.some((line) => line.sku === sku),
    );

    if (missing.length > 0) {
      throw new SkuNotInCatalogError(missing);
    }

    return lines.map((line) => ({
      sku: line.sku,
      available: line.available,
      priceUah: line.priceUah,
      isMadeToOrder: line.isMadeToOrder,
    }));
  }
}
