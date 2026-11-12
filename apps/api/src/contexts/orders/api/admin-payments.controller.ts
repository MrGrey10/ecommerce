import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../../system/auth/admin.guard';
import { PaymentExceptionsQuery } from '../application/queries/payment-exceptions.query';

@Controller('admin/payments')
@UseGuards(AdminGuard)
export class AdminPaymentsController {
  constructor(private readonly exceptions: PaymentExceptionsQuery) {}

  @Get('exceptions')
  list() {
    return this.exceptions.list();
  }
}
