export interface PresignUploadCommand {
  mime: string;
  bytes: number;
  expiresInSeconds?: number;
}

export interface PresignedUpload {
  key: string;
  url: string;
  expiresAt: Date;
}

export interface StoredObject {
  bytes: number;
  mime: string;
}

export interface MediaStorage {
  presignUpload(command: PresignUploadCommand): Promise<PresignedUpload>;
  head(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
}

export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE');
