import { ContentError } from './content.errors';

export class AssetInUseError extends ContentError {
  readonly code = 'CONFLICT';

  constructor(assetId: string, references: number) {
    super(`asset ${assetId} is used in ${references} places`, {
      assetId,
      references,
    });
  }
}
