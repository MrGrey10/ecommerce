import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';

export interface SessionClaims {
  sub: string;
  role: 'admin' | 'customer';
}

export const PREVIEW_AUDIENCE = 'preview';
export const API_AUDIENCE = 'api';
const API_TOKEN_MAX_AGE = '2m';

@Injectable()
export class TokenService {
  constructor(private readonly config: ConfigService) {}

  verifySession(token: string): SessionClaims | null {
    const payload = this.verify(
      token,
      this.config.getOrThrow<string>('NEXTAUTH_SECRET'),
      API_AUDIENCE,
      API_TOKEN_MAX_AGE,
    );

    if (!payload || typeof payload.sub !== 'string') {
      return null;
    }

    const role = payload.role;

    if (role !== 'admin' && role !== 'customer') {
      return null;
    }

    return { sub: payload.sub, role };
  }

  signPreviewToken(productId: string, expiresInSeconds = 600): string {
    return jwt.sign(
      { aud: PREVIEW_AUDIENCE },
      this.config.getOrThrow<string>('PREVIEW_SECRET'),
      {
        algorithm: 'HS256',
        subject: productId,
        expiresIn: expiresInSeconds,
      },
    );
  }

  verifyPreviewToken(token: string, productId: string): boolean {
    const payload = this.verify(
      token,
      this.config.getOrThrow<string>('PREVIEW_SECRET'),
      PREVIEW_AUDIENCE,
    );

    return payload?.sub === productId;
  }

  private verify(
    token: string,
    secret: string,
    audience?: string,
    maxAge?: string,
  ): (jwt.JwtPayload & { role?: unknown }) | null {
    try {
      const payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        audience,
        maxAge,
      });

      return typeof payload === 'string' ? null : payload;
    } catch {
      return null;
    }
  }
}
