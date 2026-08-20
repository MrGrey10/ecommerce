import { ContentError } from '../content/domain/errors/content.errors';

export class SkuNotInCatalogError extends ContentError {
  readonly code = 'NOT_FOUND';

  constructor(skus: string[]) {
    super(`no published variant for ${skus.join(', ')}`, { skus });
  }
}
