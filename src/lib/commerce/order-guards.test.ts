import { describe, expect, it } from "vitest";
import { CommerceError } from "./errors";
import { assertPreviewMatches, type CurrentCheckout, type PreviewSnapshot } from "./order-guards";

const preview: PreviewSnapshot = {
  cart_id: "cart-1",
  cart_version: 3,
  cart_hash: "cart-hash",
  address_hash: "address-hash",
  total: 700,
  max_total: 800,
  expires_at: "2026-12-27T01:00:00.000Z",
  consumed_at: null,
};

const current: CurrentCheckout = {
  cartId: "cart-1",
  cartVersion: 3,
  cartHash: "cart-hash",
  addressHash: "address-hash",
  total: 700,
  maxTotal: 800,
};

describe("preview checkout binding", () => {
  it("accepts checkout with the exact max_total bound to the preview", () => {
    expect(() => assertPreviewMatches(preview, current)).not.toThrow();
  });

  it("rejects checkout if max_total differs from the preview binding", () => {
    try {
      assertPreviewMatches(preview, { ...current, maxTotal: 900 });
      throw new Error("Expected the changed preview limit to be rejected.");
    } catch (error) {
      expect(error).toBeInstanceOf(CommerceError);
      expect(error).toMatchObject({ status: 409, code: "PREVIEW_CONTENT_CHANGED" });
    }
  });
});
