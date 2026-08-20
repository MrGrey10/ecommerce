import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type {
  Fineness,
  LexicalDoc,
  LocalizedString,
  Metal,
  MetalColor,
  ProductStatus,
  ProductType,
} from '@art-mento/shared-types';
import { ProductVariantEntity } from './product-variant.entity';
import { ProductStoneEntity } from './product-stone.entity';
import { ProductImageEntity } from './product-image.entity';

type LocalizedDoc = { uk: LexicalDoc; en: LexicalDoc };

@Entity({ schema: 'content', name: 'product' })
@Index('idx_product_status_published_at', ['status', 'publishedAt'])
export class ProductEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  slug!: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status!: ProductStatus;

  @Column({ type: 'jsonb' })
  name!: LocalizedString;

  @Column({ type: 'jsonb', nullable: true })
  description!: LocalizedDoc | null;

  @Column({ name: 'about_collection', type: 'jsonb', nullable: true })
  aboutCollection!: LocalizedDoc | null;

  @Column({ name: 'care_notes', type: 'jsonb', nullable: true })
  careNotes!: LocalizedDoc | null;

  @Column({ type: 'varchar', length: 24 })
  type!: ProductType;

  @Column({ type: 'varchar', length: 40, nullable: true })
  subtype!: string | null;

  @Column({ name: 'collection_id', type: 'uuid', nullable: true })
  collectionId!: string | null;

  @Column({ type: 'varchar', length: 12, nullable: true })
  gender!: 'women' | 'men' | 'unisex' | null;

  @Column({ type: 'varchar', length: 8 })
  metal!: Metal;

  @Column({ name: 'metal_colors', type: 'varchar', length: 8, array: true })
  metalColors!: MetalColor[];

  @Column({ type: 'varchar', length: 4 })
  fineness!: Fineness;

  @Column({ type: 'varchar', length: 16, nullable: true })
  coating!: 'rhodium' | 'gold-plated' | 'none' | null;

  @Column({ name: 'has_assay_mark', type: 'boolean', default: true })
  hasAssayMark!: boolean;

  @Column({
    name: 'average_weight_grams',
    type: 'numeric',
    precision: 8,
    scale: 2,
  })
  averageWeightGrams!: string;

  @Column({ name: 'dimensions_mm', type: 'jsonb', nullable: true })
  dimensionsMm!: { length: number; width: number; height: number } | null;

  @Column({
    name: 'shipping_weight_grams',
    type: 'numeric',
    precision: 8,
    scale: 2,
  })
  shippingWeightGrams!: string;

  @Column({ type: 'jsonb', nullable: true })
  engraving!: Record<string, unknown> | null;

  @Column({ name: 'made_to_order_days', type: 'int', nullable: true })
  madeToOrderDays!: number | null;

  @Column({ type: 'varchar', length: 20, array: true, default: () => "'{}'" })
  tags!: string[];

  @Column({ type: 'jsonb', nullable: true })
  seo!: Record<string, unknown> | null;

  @Column({
    name: 'related_product_ids',
    type: 'uuid',
    array: true,
    default: () => "'{}'",
  })
  relatedProductIds!: string[];

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  @Column({
    name: 'published_hash',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  publishedHash!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => ProductVariantEntity, (variant) => variant.product, {
    cascade: true,
  })
  variants!: ProductVariantEntity[];

  @OneToMany(() => ProductStoneEntity, (stone) => stone.product, {
    cascade: true,
  })
  stones!: ProductStoneEntity[];

  @OneToMany(() => ProductImageEntity, (image) => image.product, {
    cascade: true,
  })
  images!: ProductImageEntity[];
}
