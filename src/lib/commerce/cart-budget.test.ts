import { describe, expect, it } from "vitest";
import { CommerceError } from "./errors";
import { assertCartWithinLimit, effectiveCartLimit } from "./cart-budget";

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

  it("enforces the profile budget when the caller provides no limit", () => {
    expect(() => assertCartWithinLimit(501, effectiveCartLimit(500))).toThrow(
      expect.objectContaining({ code: "PRICE_LIMIT_EXCEEDED" }),
    );
  });

  it("does not let a caller-supplied limit override a lower profile budget", () => {
    expect(effectiveCartLimit(500, 5000)).toBe(500);
    expect(() => assertCartWithinLimit(501, effectiveCartLimit(500, 5000))).toThrow(
      expect.objectContaining({ code: "PRICE_LIMIT_EXCEEDED" }),
    );
  });

  it("honors a lower request limit and allows unbudgeted users without one", () => {
    expect(effectiveCartLimit(500, 300)).toBe(300);
    expect(effectiveCartLimit(null, 300)).toBe(300);
    expect(effectiveCartLimit(null)).toBeUndefined();
  });
});
