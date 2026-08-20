import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity({ schema: 'inventory', name: 'stock_item' })
export class StockItemEntity {
  @PrimaryColumn({ length: 32 })
  sku!: string;

  @Column({ name: 'stock_count', type: 'int', default: 0 })
  stockCount!: number;

  @Column({ name: 'reserved_count', type: 'int', default: 0 })
  reservedCount!: number;

  @Column({ name: 'is_made_to_order', type: 'boolean', default: false })
  isMadeToOrder!: boolean;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
