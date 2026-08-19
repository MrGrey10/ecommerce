export interface DomainEvent<TPayload = unknown> {
  readonly id: string;
  readonly name: string;
  readonly occurredAt: Date;
  readonly payload: TPayload;
}

export abstract class AggregateRoot {
  private events: DomainEvent[] = [];

  protected constructor(readonly id: string) {}

  protected raise(event: DomainEvent): void {
    this.events.push(event);
  }

  pullEvents(): DomainEvent[] {
    const pulled = this.events;
    this.events = [];
    return pulled;
  }
}
