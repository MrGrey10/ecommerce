import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { PlacedOrder } from '@art-mento/shared-types';
import { GetOrderByTokenQuery } from './application/queries/get-order-by-token.query';
import { PaymentOffer } from './application/queries/payment-offer';

@Injectable()
export class OrdersPublicApi {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly byToken: GetOrderByTokenQuery,
    private readonly offer: PaymentOffer,
  ) {}

  async findPlaced(id: string): Promise<PlacedOrder | null> {
    const rows = await this.dataSource.query<{ confirmation_token: string }[]>(
      'SELECT confirmation_token FROM orders."order" WHERE id = $1',
      [id],
    );

    if (rows.length === 0) {
      return null;
    }

    const read = await this.byToken.execute(rows[0].confirmation_token);

    return read
      ? {
          order: read.view,
          confirmationToken: rows[0].confirmation_token,
          payment: this.offer.for(read),
        }
      : null;
  }
}
