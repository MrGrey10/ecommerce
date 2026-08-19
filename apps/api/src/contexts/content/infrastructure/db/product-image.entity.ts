import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { LocalizedString } from '@art-mento/shared-types';
import { MediaAssetEntity } from './media-asset.entity';
import { ProductEntity } from './product.entity';

@Entity({ schema: 'content', name: 'product_image' })
@Index('idx_image_product', ['productId'])
export class ProductImageEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ name: 'asset_id', type: 'uuid' })
  assetId!: string;

  @Column({ type: 'jsonb' })
  alt!: LocalizedString;

  @Column({ type: 'jsonb', nullable: true })
  focal!: { x: number; y: number } | null;

  @Column({ type: 'int' })
  order!: number;

  @ManyToOne(() => ProductEntity, (product) => product.images, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product!: ProductEntity;

  @ManyToOne(() => MediaAssetEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'asset_id' })
  asset!: MediaAssetEntity;
}
