import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StockItemEntity } from './infrastructure/db/stock-item.entity';
import { InventoryPublicApi } from './public-api';

@Module({
  imports: [TypeOrmModule.forFeature([StockItemEntity])],
  providers: [
    {
      provide: InventoryPublicApi,
      inject: [DataSource],
      useFactory: (dataSource: DataSource) =>
        new InventoryPublicApi(dataSource.manager),
    },
  ],
  exports: [InventoryPublicApi],
})
export class InventoryModule {}
