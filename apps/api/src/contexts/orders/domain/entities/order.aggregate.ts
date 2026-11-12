import {
  ORDER_HOLD_CAP_MINUTES,
  type DeliveryMethod,
  type OrderStatus,
} from '@art-mento/shared-types';
import { AggregateRoot } from '../../../../system/ddd/aggregate-root';
import { newUuid } from '../../../../system/ddd/uuid';
import { OrderPlacedEvent } from '../events/order-placed.event';
import { OrderPaidEvent } from '../events/order-paid.event';
import { InvalidTransitionError } from '../errors/invalid-transition.error';
import { Money } from '../value-objects/money.vo';
import { Phone } from '../value-objects/phone.vo';

export interface OrderLineProps {
  sku: string;
  quantity: number;
  unitPriceUah: number;
  specSnapshot: unknown;
}

export interface PlaceOrderProps {
  orderNumber: string;
  channel: string;
  lines: OrderLineProps[];
  shippingUah: number;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  reservedUntil: Date;
  placedAt: Date;
  idempotencyKey: string;
}

export interface OrderProps extends PlaceOrderProps {
  id: string;
  status: OrderStatus;
  confirmationToken: string;
  subtotalUah: number;
  totalUah: number;
  paymentProvider: string | null;
  paymentReference: string | null;
}

export type RestoreOrderProps = OrderProps;

export interface OrderTransition {
  from: OrderStatus;
  to: OrderStatus;
  actor: string;
  reason: string | null;
}

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['in_production', 'refunded'],
  in_production: ['shipped', 'refunded'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export class Order extends AggregateRoot {
  private readonly moves: OrderTransition[] = [];

  private constructor(
    id: string,
    private props: OrderProps,
  ) {
    super(id);
  }

  static place(props: PlaceOrderProps): Order {
    if (props.lines.length === 0) {
      throw new Error('an order needs at least one line');
    }

    Phone.of(props.customerPhone);

    const subtotal = props.lines.reduce(
      (total, line) =>
        total.plus(Money.kopiyky(line.unitPriceUah).times(line.quantity)),
      Money.kopiyky(0),
    );
    const shipping = Money.kopiyky(props.shippingUah);
    const id = newUuid();

    const order = new Order(id, {
      ...props,
      id,
      status: 'pending',
      confirmationToken: newUuid(),
      subtotalUah: subtotal.value,
      totalUah: subtotal.plus(shipping).value,
      paymentProvider: null,
      paymentReference: null,
    });

    order.raise(
      new OrderPlacedEvent({
        orderId: id,
        orderNumber: props.orderNumber,
        totalUah: order.props.totalUah,
        skus: props.lines.map((line) => line.sku),
      }),
    );

    return order;
  }

  static restore(props: RestoreOrderProps): Order {
    return new Order(props.id, props);
  }

  get transitions(): OrderTransition[] {
    return this.moves;
  }

  pay(reference: string, provider: string): void {
    this.moveTo('paid', provider, null);
    this.props = {
      ...this.props,
      paymentProvider: provider,
      paymentReference: reference,
    };

    this.raise(
      new OrderPaidEvent({
        orderId: this.props.id,
        orderNumber: this.props.orderNumber,
        totalUah: this.props.totalUah,
        provider,
        reference,
      }),
    );
  }

  cancel(reason: string, actor: string): void {
    this.moveTo('cancelled', actor, reason);
  }

  holdCap(): Date {
    return new Date(
      this.props.placedAt.getTime() + ORDER_HOLD_CAP_MINUTES * 60_000,
    );
  }

  extendHold(until: Date): Date {
    if (this.props.status !== 'pending') {
      throw new InvalidTransitionError(this.props.status, 'pending');
    }

    const reservedUntil = new Date(
      Math.min(
        Math.max(this.props.reservedUntil.getTime(), until.getTime()),
        this.holdCap().getTime(),
      ),
    );
    this.props = { ...this.props, reservedUntil };

    return reservedUntil;
  }

  toProps(): OrderProps {
    return this.props;
  }

  private moveTo(to: OrderStatus, actor: string, reason: string | null): void {
    const from = this.props.status;

    if (!ALLOWED[from].includes(to)) {
      throw new InvalidTransitionError(from, to);
    }

    this.props = { ...this.props, status: to };
    this.moves.push({ from, to, actor, reason });
  }
}
