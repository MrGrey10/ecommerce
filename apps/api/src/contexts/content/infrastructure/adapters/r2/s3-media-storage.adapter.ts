import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  MediaStorage,
  PresignUploadCommand,
  PresignedUpload,
  StoredObject,
} from '../../../domain/ports/media-storage.port';

export interface S3MediaStorageConfig {
  bucket: string;
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  publicBaseUrl?: string;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const DEFAULT_EXPIRY_SECONDS = 300;

export class S3MediaStorage implements MediaStorage {
  private readonly client: S3Client;

  constructor(private readonly config: S3MediaStorageConfig) {
    this.client = new S3Client({
      region: 'auto',
      endpoint:
        config.endpoint ??
        `https://${config.accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async presignUpload({
    mime,
    bytes,
    expiresInSeconds,
  }: PresignUploadCommand): Promise<PresignedUpload> {
    const extension = EXTENSION_BY_MIME[mime] ?? 'bin';
    const key = `media/${randomUUID()}.${extension}`;
    const expiresIn = expiresInSeconds ?? DEFAULT_EXPIRY_SECONDS;

    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        ContentType: mime,
        ContentLength: bytes,
      }),
      {
        expiresIn,
        signableHeaders: new Set(['content-type', 'content-length']),
      },
    );

    return { key, url, expiresAt: new Date(Date.now() + expiresIn * 1000) };
  }

  async head(key: string): Promise<StoredObject | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );

      return {
        bytes: result.ContentLength ?? 0,
        mime: result.ContentType ?? 'application/octet-stream',
      };
    } catch (error) {
      if (this.isNotFound(error)) {
        return null;
      }

      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
    );
  }

  publicUrl(key: string): string {
    const base =
      this.config.publicBaseUrl ??
      `${this.config.endpoint ?? ''}/${this.config.bucket}`;

    return `${base.replace(/\/$/, '')}/${key}`;
  }

  private isNotFound(error: unknown): boolean {
    const status = (error as { $metadata?: { httpStatusCode?: number } })
      .$metadata?.httpStatusCode;
    const name = (error as { name?: string }).name;

    return status === 404 || name === 'NotFound' || name === 'NoSuchKey';
  }
}
