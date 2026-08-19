import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProductEntity } from './product.entity';

@Entity({ schema: 'content', name: 'product_stone' })
@Index('idx_stone_product', ['productId'])
export class ProductStoneEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ type: 'varchar', length: 16 })
  kind!: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  color!: string | null;

  @Column({
    name: 'carat_total',
    type: 'numeric',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  caratTotal!: string | null;

  @Column({ type: 'int', nullable: true })
  count!: number | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  cut!: string | null;

  @Column({ type: 'varchar', length: 12, nullable: true })
  origin!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  certificate!: Record<string, unknown> | null;

  @Column({ type: 'int', default: 0 })
  order!: number;

  @ManyToOne(() => ProductEntity, (product) => product.stones, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product!: ProductEntity;
}
