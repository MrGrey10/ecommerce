import { Module } from '@nestjs/common';
import { AdminGuard } from './admin.guard';
import { TokenService } from './token.service';

@Module({
  providers: [TokenService, AdminGuard],
  exports: [TokenService, AdminGuard],
})
export class AuthModule {}
