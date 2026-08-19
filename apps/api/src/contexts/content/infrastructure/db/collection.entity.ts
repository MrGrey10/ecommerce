import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { LexicalDoc } from '@art-mento/shared-types';
import type { LocalizedString } from '@art-mento/shared-types';

@Entity({ schema: 'content', name: 'collection' })
export class CollectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  slug!: string;

  @Column({ type: 'jsonb' })
  name!: LocalizedString;

  @Column({ type: 'jsonb', nullable: true })
  story!: { uk: LexicalDoc; en: LexicalDoc } | null;

  @Column({ name: 'hero_asset_id', type: 'uuid', nullable: true })
  heroAssetId!: string | null;

  @Column({ type: 'int', default: 0 })
  order!: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status!: 'draft' | 'published' | 'archived';

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
