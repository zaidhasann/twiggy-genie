import { CommerceError } from "./errors";

export function effectiveCartLimit(
  profileBudget: number | null,
  requestedLimit?: number,
): number | undefined {
  const limits = [profileBudget, requestedLimit]
    .filter((limit): limit is number => limit !== null && limit !== undefined);
  return limits.length === 0 ? undefined : Math.min(...limits);
}

export function assertCartWithinLimit(total: number, maxCartTotal: number | undefined): void {
  if (maxCartTotal !== undefined && total > maxCartTotal) {
    throw new CommerceError(
      `This change would exceed your ₹${maxCartTotal} cart limit.`,
      422,
      "PRICE_LIMIT_EXCEEDED",
    );
  }
}
