'use server';

import { revalidatePath } from 'next/cache';
import { productDraftInputSchema, type ProductDraftInput } from '@art-mento/shared-types';
import {
  AdminApiError,
  adminDeleteAsset,
  adminListAssets,
  adminRestoreRevision,
  adminUpdateAssetAlt,
  createProduct,
  publishProduct,
  registerAsset,
  requestUploadUrl,
  updateProduct,
} from '@/shared/admin/client';
import { requireAdmin } from '@/shared/admin/require-admin';

export interface ActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  data?: T;
}

const failure = (error: unknown): ActionResult<never> => {
  if (error instanceof AdminApiError) {
    return { ok: false, message: error.message };
  }

  return { ok: false, message: error instanceof Error ? error.message : 'something went wrong' };
};

export const saveProduct = async (
  id: string | null,
  input: ProductDraftInput,
): Promise<ActionResult<{ id: string }>> => {
  const claims = await requireAdmin();
  const parsed = productDraftInputSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues
        .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
        .join('; '),
    };
  }

  try {
    const saved = id
      ? await updateProduct(claims.sub, id, parsed.data)
      : await createProduct(claims.sub, parsed.data);

    revalidatePath('/admin');

    return { ok: true, data: { id: saved.id } };
  } catch (error) {
    return failure(error);
  }
};

export const listAssets = async () => {
  const claims = await requireAdmin();

  return adminListAssets(claims.sub);
};

export const setAssetAlt = async (
  id: string,
  alt: { uk: string; en: string },
): Promise<ActionResult> => {
  const claims = await requireAdmin();

  try {
    await adminUpdateAssetAlt(claims.sub, id, alt);

    revalidatePath('/admin/media');

    return { ok: true };
  } catch (error) {
    return failure(error);
  }
};

export const deleteAsset = async (id: string): Promise<ActionResult> => {
  const claims = await requireAdmin();

  try {
    await adminDeleteAsset(claims.sub, id);

    revalidatePath('/admin/media');

    return { ok: true };
  } catch (error) {
    return failure(error);
  }
};

export const restoreRevision = async (
  id: string,
  revisionId: string,
): Promise<ActionResult<{ status: string }>> => {
  const claims = await requireAdmin();

  try {
    const restored = await adminRestoreRevision(claims.sub, id, revisionId);

    revalidatePath('/admin');

    return { ok: true, data: { status: restored.status } };
  } catch (error) {
    return failure(error);
  }
};

export const publish = async (id: string): Promise<ActionResult<{ skus: string[] }>> => {
  const claims = await requireAdmin();

  try {
    const result = await publishProduct(claims.sub, id);

    revalidatePath('/admin');

    return { ok: true, data: { skus: result.skus } };
  } catch (error) {
    return failure(error);
  }
};

export const startUpload = async (request: {
  mime: string;
  bytes: number;
  checksum: string;
}): Promise<ActionResult<{ assetId: string; key: string; uploadUrl: string }>> => {
  const claims = await requireAdmin();

  try {
    const presigned = await requestUploadUrl(claims.sub, request);

    return {
      ok: true,
      data: { assetId: presigned.assetId, key: presigned.key, uploadUrl: presigned.uploadUrl },
    };
  } catch (error) {
    return failure(error);
  }
};

export const finishUpload = async (request: {
  assetId: string;
  width: number;
  height: number;
  lqip?: string;
  alt?: { uk: string; en: string };
}): Promise<ActionResult<{ key: string }>> => {
  const claims = await requireAdmin();

  try {
    const asset = await registerAsset(claims.sub, request);

    revalidatePath('/admin/media');

    return { ok: true, data: { key: asset.key } };
  } catch (error) {
    return failure(error);
  }
};
