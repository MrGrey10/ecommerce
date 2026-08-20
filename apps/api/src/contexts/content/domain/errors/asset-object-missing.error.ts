import { ContentError } from './content.errors';

export class AssetObjectMissingError extends ContentError {
  readonly code = 'VALIDATION_FAILED';

  constructor(key: string, reason: string) {
    super(`media object ${key} cannot be registered: ${reason}`, {
      key,
      reason,
    });
  }
}
