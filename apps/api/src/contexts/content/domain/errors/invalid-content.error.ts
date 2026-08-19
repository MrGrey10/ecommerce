import { ContentError } from './content.errors';

export class InvalidContentError extends ContentError {
  readonly code = 'VALIDATION_FAILED';

  constructor(issues: { path: string; message: string }[]) {
    super(
      `content payload is invalid: ${issues.map((i) => `${i.path} ${i.message}`).join('; ')}`,
      {
        issues,
      },
    );
  }
}
