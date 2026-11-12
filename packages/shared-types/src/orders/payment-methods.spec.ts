import { ORDER_HOLD_CAP_MINUTES } from "./payment-methods";

describe("payment methods", () => {
  it("caps an order hold at an hour", () => {
    expect(ORDER_HOLD_CAP_MINUTES).toBe(60);
  });
});
