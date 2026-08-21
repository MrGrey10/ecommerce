import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { DomainErrorFilter } from './domain-error.filter';
import { DomainError } from '../errors/domain.error';
import { ValidationFailedError } from '../errors/validation-failed.error';

class NotFoundTestError extends DomainError {
  readonly code = 'NOT_FOUND';
}

interface Captured {
  status: number;
  body: { error: { code: string; message: string } };
}

const hostFor = (captured: Captured) =>
  ({
    switchToHttp: () => ({
      getResponse: () => ({
        status(code: number) {
          captured.status = code;

          return this;
        },
        json(body: Captured['body']) {
          captured.body = body;

          return this;
        },
      }),
    }),
  }) as unknown as ArgumentsHost;

describe('DomainErrorFilter', () => {
  const filter = new DomainErrorFilter();
  let captured: Captured;

  beforeEach(() => {
    captured = { status: 0, body: { error: { code: '', message: '' } } };
    jest.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
  });

  it('gives a 401 its own code, so the client can ask for a new sign-in', () => {
    filter.catch(new UnauthorizedException('token expired'), hostFor(captured));

    expect(captured.status).toBe(401);
    expect(captured.body.error.code).toBe('UNAUTHORIZED');
  });

  it('reports a too-large body as a validation failure, not an internal error', () => {
    filter.catch(new PayloadTooLargeException(), hostFor(captured));

    expect(captured.status).toBe(413);
    expect(captured.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('does not guess a code for a conflict it cannot tell apart', () => {
    filter.catch(new ConflictException('stock ran out'), hostFor(captured));

    expect(captured.status).toBe(409);
    expect(captured.body.error.code).toBe('CONFLICT');
  });

  it('maps a domain not-found to 404 with its code', () => {
    filter.catch(
      new NotFoundTestError('product ring does not exist'),
      hostFor(captured),
    );

    expect(captured.status).toBe(404);
    expect(captured.body.error.code).toBe('NOT_FOUND');
  });

  it('maps a validation error to 400', () => {
    filter.catch(
      new ValidationFailedError([{ path: 'slug', message: 'is wrong' }]),
      hostFor(captured),
    );

    expect(captured.status).toBe(400);
    expect(captured.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('maps an http exception to its own status', () => {
    filter.catch(new NotFoundException('gone'), hostFor(captured));

    expect(captured.status).toBe(404);
  });

  it('maps a bad request exception to 400', () => {
    filter.catch(new BadRequestException('nope'), hostFor(captured));

    expect(captured.status).toBe(400);
    expect(captured.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('answers 503 when the database refuses the connection, not 500', () => {
    const refused = new AggregateError([
      Object.assign(new Error('connect ECONNREFUSED'), {
        code: 'ECONNREFUSED',
      }),
    ]);

    filter.catch(refused, hostFor(captured));

    expect(captured.status).toBe(503);
    expect(captured.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('answers 503 for a query that failed because the connection dropped', () => {
    const dropped = new QueryFailedError(
      'SELECT 1',
      [],
      Object.assign(new Error('terminated'), { code: 'ECONNRESET' }),
    );

    filter.catch(dropped, hostFor(captured));

    expect(captured.status).toBe(503);
  });

  it('answers 503 when the host cannot be resolved', () => {
    filter.catch(
      Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }),
      hostFor(captured),
    );

    expect(captured.status).toBe(503);
  });

  it('never leaks an unexpected error to the client', () => {
    filter.catch(
      new Error('SELECT * FROM users WHERE password = ...'),
      hostFor(captured),
    );

    expect(captured.status).toBe(500);
    expect(captured.body.error.code).toBe('INTERNAL');
    expect(captured.body.error.message).not.toContain('SELECT');
  });
});
