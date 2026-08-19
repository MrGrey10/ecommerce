import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { MetalColor } from '@art-mento/shared-types';
import { ProductEntity } from './product.entity';

@Entity({ schema: 'content', name: 'product_variant' })
@Index('idx_variant_product', ['productId'])
export class ProductVariantEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ unique: true, length: 32 })
  sku!: string;

  @Column({ name: 'metal_color', type: 'varchar', length: 8 })
  metalColor!: MetalColor;

  @Column({ type: 'varchar', length: 12, nullable: true })
  size!: string | null;

  @Column({
    name: 'carat_total',
    type: 'numeric',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  caratTotal!: string | null;

  @Column({ name: 'price_uah', type: 'int' })
  priceUah!: number;

  @Column({ name: 'compare_at_price_uah', type: 'int', nullable: true })
  compareAtPriceUah!: number | null;

  @Column({
    name: 'weight_grams',
    type: 'numeric',
    precision: 8,
    scale: 2,
    nullable: true,
  })
  weightGrams!: string | null;

  @Column({ type: 'int', default: 0 })
  order!: number;

  @ManyToOne(() => ProductEntity, (product) => product.variants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product!: ProductEntity;
}
