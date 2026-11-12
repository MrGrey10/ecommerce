import {
  ORDER_HOLD_CAP_MINUTES,
  startPaymentInputSchema,
} from "./payment-methods";

describe("payment methods", () => {
  it("caps an order hold at an hour", () => {
    expect(ORDER_HOLD_CAP_MINUTES).toBe(60);
  });

  it("accepts a stripe start in english", () => {
    expect(
      startPaymentInputSchema.safeParse({ method: "stripe", locale: "en" })
        .success
    ).toBe(true);
  });

  it("rejects a method that is not a rail", () => {
    expect(
      startPaymentInputSchema.safeParse({ method: "crypto", locale: "uk" })
        .success
    ).toBe(false);
  });

  it("rejects a start with no locale", () => {
    expect(
      startPaymentInputSchema.safeParse({ method: "stripe" }).success
    ).toBe(false);
  });
});
