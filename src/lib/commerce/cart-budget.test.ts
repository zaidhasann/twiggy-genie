import { describe, expect, it } from "vitest";
import { CommerceError } from "./errors";
import { assertCartWithinLimit } from "./cart-budget";

describe("cart price limits", () => {
  it("allows a cart exactly at the limit", () => {
    expect(() => assertCartWithinLimit(500, 500)).not.toThrow();
  });

  it("rejects a cart above the limit with a specific commerce error", () => {
    try {
      assertCartWithinLimit(501, 500);
      throw new Error("Expected the price limit to be enforced.");
    } catch (error) {
      expect(error).toBeInstanceOf(CommerceError);
      expect(error).toMatchObject({ status: 422, code: "PRICE_LIMIT_EXCEEDED" });
    }
  });

  it("does not apply an absent limit", () => {
    expect(() => assertCartWithinLimit(5000, undefined)).not.toThrow();
  });
});
