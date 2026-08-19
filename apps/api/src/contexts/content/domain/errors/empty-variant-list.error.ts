import { ContentError } from './content.errors';

export class EmptyVariantListError extends ContentError {
  readonly code = 'VALIDATION_FAILED';

  constructor(slug: string) {
    super(
      `product ${slug} needs at least one variant before it can be published`,
      { slug },
    );
  }
}
