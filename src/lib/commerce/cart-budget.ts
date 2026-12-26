import { CommerceError } from "./errors";

export function assertCartWithinLimit(total: number, maxCartTotal: number | undefined): void {
  if (maxCartTotal !== undefined && total > maxCartTotal) {
    throw new CommerceError(
      `This change would exceed your ₹${maxCartTotal} cart limit.`,
      422,
      "PRICE_LIMIT_EXCEEDED",
    );
  }
}
