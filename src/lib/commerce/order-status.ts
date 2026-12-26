import type { OrderRow } from "./types";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export function computedOrderStatus(
  order: Pick<OrderRow, "placed_at" | "prep_minutes" | "eta_minutes" | "cancelled_at">,
  now = new Date(),
): OrderStatus {
  if (order.cancelled_at) {
    return "CANCELLED";
  }
  const elapsedMinutes = Math.max(0, (now.getTime() - new Date(order.placed_at).getTime()) / 60_000);
  if (elapsedMinutes < 1) {
    return "PLACED";
  }
  if (elapsedMinutes < 2) {
    return "ACCEPTED";
  }
  if (elapsedMinutes < 2 + order.prep_minutes) {
    return "PREPARING";
  }
  if (elapsedMinutes < 2 + order.eta_minutes) {
    return "OUT_FOR_DELIVERY";
  }
  return "DELIVERED";
}
