import { CommerceError } from "./errors";

export function effectivePreviewMaxTotal(
  profileBudget: number | null,
  requestedMaxTotal?: number,
): number | null {
  return requestedMaxTotal ?? profileBudget;
}

export function cartBudgetWarning(total: number, profileBudget: number | null): string | null {
  if (profileBudget === null || total <= profileBudget) {
    return null;
  }
  return `Cart total ₹${total} is above your ₹${profileBudget} profile budget. Preview defaults to that budget unless an explicit higher max_total is requested.`;
}

export function assertCartWithinLimit(total: number, maxTotal: number | undefined): void {
  if (maxTotal !== undefined && total > maxTotal) {
    throw new CommerceError(
      `This change would exceed your explicit ₹${maxTotal} limit.`,
      422,
      "PRICE_LIMIT_EXCEEDED",
    );
  }
}

export function assertPreviewWithinLimit(total: number, maxTotal: number | null): void {
  if (maxTotal !== null && total > maxTotal) {
    throw new CommerceError(
      `Order total ₹${total} exceeds the ₹${maxTotal} preview limit.`,
      422,
      "PREVIEW_MAX_TOTAL_EXCEEDED",
    );
  }
}
