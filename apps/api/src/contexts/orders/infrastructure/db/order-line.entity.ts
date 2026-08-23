import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order_line' })
export class OrderLineEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_id' })
  orderId!: string;

  @Column()
  sku!: string;

  @Column()
  quantity!: number;

  @Column({ name: 'unit_price_uah' })
  unitPriceUah!: number;

  @Column({ name: 'line_total_uah' })
  lineTotalUah!: number;

  @Column({ name: 'spec_snapshot', type: 'jsonb' })
  specSnapshot!: unknown;
}
