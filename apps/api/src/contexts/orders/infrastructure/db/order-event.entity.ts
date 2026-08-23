import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ schema: 'orders', name: 'order_event' })
export class OrderEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'order_id' })
  orderId!: string;

  @Column({ name: 'from_status', type: 'varchar', nullable: true })
  fromStatus!: string | null;

  @Column({ name: 'to_status' })
  toStatus!: string;

  @Column()
  actor!: string;

  @Column({ type: 'varchar', nullable: true })
  reason!: string | null;
}
