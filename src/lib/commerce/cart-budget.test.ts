import { describe, expect, it } from "vitest";
import { CommerceError } from "./errors";
import {
  assertCartWithinLimit,
  assertPreviewWithinLimit,
  cartBudgetWarning,
  effectivePreviewMaxTotal,
} from "./cart-budget";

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

  it("does not reject cart changes for exceeding the profile budget", () => {
    expect(() => assertCartWithinLimit(501, undefined)).not.toThrow();
  });

  it("warns when cart total exceeds the profile budget", () => {
    expect(cartBudgetWarning(501, 500)).toContain("above your ₹500 profile budget");
    expect(cartBudgetWarning(500, 500)).toBeNull();
    expect(cartBudgetWarning(501, null)).toBeNull();
  });

  it("defaults preview max_total to profile budget but honors an explicit higher amount", () => {
    expect(effectivePreviewMaxTotal(500)).toBe(500);
    expect(effectivePreviewMaxTotal(500, 800)).toBe(800);
    expect(effectivePreviewMaxTotal(null)).toBeNull();
  });

  it("rejects a preview over its selected max_total with a clear reason", () => {
    expect(() => assertPreviewWithinLimit(501, 500)).toThrow(
      "Order total ₹501 exceeds the ₹500 preview limit.",
    );
    expect(() => assertPreviewWithinLimit(500, 500)).not.toThrow();
    expect(() => assertPreviewWithinLimit(501, null)).not.toThrow();
  });

  it("continues enforcing an explicitly supplied cart-edit limit", () => {
    try {
      assertCartWithinLimit(501, 500);
      throw new Error("Expected the explicit limit to be enforced.");
    } catch (error) {
      expect(error).toBeInstanceOf(CommerceError);
      expect(error).toMatchObject({ status: 422, code: "PRICE_LIMIT_EXCEEDED" });
    }
  });
});
