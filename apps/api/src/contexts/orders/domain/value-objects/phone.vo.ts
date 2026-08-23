import { ukrainianPhoneSchema } from '@art-mento/shared-types';

export class Phone {
  private constructor(readonly value: string) {}

  static of(value: string): Phone {
    return new Phone(ukrainianPhoneSchema.parse(value));
  }
}
