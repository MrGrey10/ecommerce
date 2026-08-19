import { ContentError } from './content.errors';

export class SlugTakenError extends ContentError {
  readonly code = 'VALIDATION_FAILED';

  constructor(slug: string) {
    super(`slug ${slug} is already used by another product`, { slug });
  }
}
