import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { TokenService } from './token.service';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { session?: unknown }>();
    const header = request.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('a session token is required');
    }

    const claims = this.tokens.verifySession(header.slice('Bearer '.length));

    if (!claims) {
      throw new UnauthorizedException('the session token is not valid');
    }

    if (claims.role !== 'admin') {
      throw new ForbiddenException('this route is for administrators');
    }

    request.session = claims;

    return true;
  }
}
