import { z } from 'zod';
import { localizedStringSchema } from './localized-string';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const uploadMimeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

export const uploadUrlRequestSchema = z.object({
  mime: uploadMimeSchema,
  bytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  checksum: z.string().regex(/^[a-f0-9]{64}$/, 'checksum must be lowercase sha256 hex'),
  filename: z.string().trim().max(200).optional(),
});

export const uploadUrlResponseSchema = z.object({
  assetId: z.string().uuid(),
  key: z.string().min(1),
  uploadUrl: z.string().url(),
  expiresAt: z.string(),
});

export const registerAssetRequestSchema = z.object({
  assetId: z.string().uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  lqip: z.string().max(4096).optional(),
  alt: localizedStringSchema.optional(),
});

export const mediaAssetSchema = z.object({
  id: z.string().uuid(),
  key: z.string(),
  mime: uploadMimeSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  lqip: z.string().optional(),
  alt: localizedStringSchema.optional(),
  createdAt: z.string(),
});

export type UploadUrlRequest = z.infer<typeof uploadUrlRequestSchema>;
export type UploadUrlResponse = z.infer<typeof uploadUrlResponseSchema>;
export type RegisterAssetRequest = z.infer<typeof registerAssetRequestSchema>;
export type MediaAsset = z.infer<typeof mediaAssetSchema>;
