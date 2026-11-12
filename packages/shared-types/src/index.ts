export type Locale = 'uk' | 'en';
export type Currency = 'UAH' | 'USD' | 'EUR';

export interface LocalizedString {
  uk: string;
  en: string;
}

export * from './content/localized-string';
export * from './content/lexical';
export * from './content/product';
export * from './content/product-document';
export * from './content/media';
export * from './cart/cart';
export * from './orders/orders';
export * from './orders/payment';
export * from './orders/payment-methods';
export * from './validation/field-errors';
