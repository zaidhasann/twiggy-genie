import { CommerceError } from "./errors";

export type PreviewSnapshot = {
  cart_id: string;
  cart_version: number;
  cart_hash: string;
  address_hash: string;
  total: number;
  max_total: number | null;
  expires_at: string;
  consumed_at: string | null;
};

export type CurrentCheckout = {
  cartId: string;
  cartVersion: number;
  cartHash: string;
  addressHash: string;
  total: number;
  maxTotal: number | null;
};

export function assertPreviewFresh(preview: PreviewSnapshot, now = new Date()): void {
  if (preview.consumed_at || new Date(preview.expires_at).getTime() <= now.getTime()) {
    throw new CommerceError("This preview expired or has already been used.", 409, "PREVIEW_EXPIRED_OR_USED");
  }
}

export function assertPreviewMatches(preview: PreviewSnapshot, current: CurrentCheckout): void {
  if (
    current.cartId !== preview.cart_id ||
    current.cartVersion !== preview.cart_version ||
    current.cartHash !== preview.cart_hash ||
    current.addressHash !== preview.address_hash ||
    current.total !== preview.total ||
    current.maxTotal !== preview.max_total
  ) {
    throw new CommerceError(
      "Your cart or delivery address changed. Create a new preview.",
      409,
      "PREVIEW_CONTENT_CHANGED",
    );
  }
}

export function assertHighValueConfirmed(total: number, confirmed: boolean): void {
  if (total > 2000 && !confirmed) {
    throw new CommerceError(
      "Orders over ₹2,000 need explicit high-value confirmation.",
      409,
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
    );
  }
}
