import {
  decodePayload,
  encodePayload,
  matchesSignature,
  signPayload,
} from './liqpay-signature';

describe('signPayload', () => {
  it('is base64 of sha1 over the private key wrapped around the data', () => {
    expect(signPayload('private', 'data')).toBe('+oP3tDcYk+HijfJ9h4iW1n6Qr60=');
  });

  it('changes when a single byte of the data changes', () => {
    const key = 'sandbox_private_key_9f1d2c3b';

    expect(signPayload(key, 'eyJ2ZXJzaW9uIjozfQ==')).not.toBe(
      signPayload(key, 'eyJ2ZXJzaW9uIjo0fQ=='),
    );
  });
});

describe('matchesSignature', () => {
  it('accepts an identical signature', () => {
    expect(
      matchesSignature(
        '+oP3tDcYk+HijfJ9h4iW1n6Qr60=',
        '+oP3tDcYk+HijfJ9h4iW1n6Qr60=',
      ),
    ).toBe(true);
  });

  it('refuses a different signature, and one of another length', () => {
    expect(
      matchesSignature(
        '+oP3tDcYk+HijfJ9h4iW1n6Qr60=',
        'AAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      ),
    ).toBe(false);
    expect(matchesSignature('+oP3tDcYk+HijfJ9h4iW1n6Qr60=', 'short')).toBe(
      false,
    );
  });
});

describe('encodePayload and decodePayload', () => {
  it('carries a payload through base64 unchanged', () => {
    const payload = { version: 3, order_id: 'a2f9', amount: '10630.00' };

    expect(decodePayload(encodePayload(payload))).toEqual(payload);
  });

  it('refuses data that is not base64 json', () => {
    expect(() => decodePayload('not base64 json')).toThrow();
  });
});
