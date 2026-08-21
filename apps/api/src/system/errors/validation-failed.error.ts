import { DomainError } from './domain.error';

export interface ValidationIssue {
  path: string;
  message: string;
}

export class ValidationFailedError extends DomainError {
  readonly code = 'VALIDATION_FAILED';

  constructor(issues: ValidationIssue[]) {
    super(
      `payload is invalid: ${issues.map((issue) => `${issue.path} ${issue.message}`).join('; ')}`,
      { issues },
    );
  }
}
