import { ContentError } from './content.errors';

export class AssetNotFoundError extends ContentError {
  readonly code = 'NOT_FOUND';

  constructor(assetId: string) {
    super(`media asset ${assetId} does not exist`, { assetId });
  }
}
