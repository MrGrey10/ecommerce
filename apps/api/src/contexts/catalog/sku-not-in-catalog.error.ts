import { DomainError } from '../../system/errors/domain.error';

export class SkuNotInCatalogError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor(skus: string[]) {
    super(`no published variant for ${skus.join(', ')}`, { skus });
  }
}
