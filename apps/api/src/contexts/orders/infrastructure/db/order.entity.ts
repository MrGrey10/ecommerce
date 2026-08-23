import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order' })
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_number' })
  orderNumber!: string;

  @Column()
  status!: string;

  @Column()
  channel!: string;

  @Column()
  currency!: string;

  @Column({ name: 'subtotal_uah' })
  subtotalUah!: number;

  @Column({ name: 'shipping_uah' })
  shippingUah!: number;

  @Column({ name: 'total_uah' })
  totalUah!: number;

  @Column({ name: 'delivery_method' })
  deliveryMethod!: string;

  @Column({ name: 'delivery_address' })
  deliveryAddress!: string;

  @Column({ name: 'customer_name' })
  customerName!: string;

  @Column({ name: 'customer_phone' })
  customerPhone!: string;

  @Column({ name: 'customer_email', type: 'varchar', nullable: true })
  customerEmail!: string | null;

  @Column({ name: 'idempotency_key' })
  idempotencyKey!: string;

  @Column({ name: 'confirmation_token' })
  confirmationToken!: string;

  @Column({ name: 'payment_provider', type: 'varchar', nullable: true })
  paymentProvider!: string | null;

  @Column({ name: 'payment_reference', type: 'varchar', nullable: true })
  paymentReference!: string | null;

  @Column({ name: 'reserved_until', type: 'timestamptz' })
  reservedUntil!: Date;

  @Column({ name: 'placed_at', type: 'timestamptz' })
  placedAt!: Date;
}
