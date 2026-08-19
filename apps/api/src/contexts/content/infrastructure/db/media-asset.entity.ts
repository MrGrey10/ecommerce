import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { LocalizedString } from '@art-mento/shared-types';

@Entity({ schema: 'content', name: 'media_asset' })
export class MediaAssetEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  key!: string;

  @Column()
  mime!: string;

  @Column({ type: 'int', nullable: true })
  width!: number | null;

  @Column({ type: 'int', nullable: true })
  height!: number | null;

  @Column({ type: 'int' })
  bytes!: number;

  @Column({ type: 'text', nullable: true })
  lqip!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  alt!: LocalizedString | null;

  @Column({ length: 64 })
  checksum!: string;

  @Column({ type: 'boolean', default: false })
  ready!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
