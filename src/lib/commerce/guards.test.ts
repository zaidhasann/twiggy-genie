import { describe, expect, it } from "vitest";
import { etaMinutes, isDishAllowed, isRestaurantOpen, travelMinutes } from "./guards";
import { computedOrderStatus } from "./order-status";
import { assertHighValueConfirmed, assertPreviewFresh, assertPreviewMatches } from "./order-guards";
import { CommerceError } from "./errors";
import type { Dish, Restaurant } from "./types";
import type { Profile } from "@/lib/profile-types";

const profile: Profile = {
  user_id: "user-1",
  city: "Bengaluru",
  address: "Indiranagar",
  lat: 12.9716,
  lng: 77.5946,
  diet: "veg",
  allergens: ["peanut"],
  budget: null,
  updated_at: "2026-01-01T00:00:00.000Z",
};

const dish: Dish = {
  id: "D0001",
  restaurant_id: "R001",
  name: "Dosa",
  veg_type: "veg",
  jain_friendly: true,
  spice_level: 1,
  allergens: [],
  price: 200,
  prep_minutes: 10,
  rating: 4.5,
};

const restaurant: Restaurant = {
  id: "R001",
  name: "Test Restaurant",
  city: "Bengaluru",
  cuisine: "South Indian",
  lat: 12.9716,
  lng: 77.5946,
  rating: 4.5,
  open_hours: "22:00-04:00",
  is_open: true,
  price_band: 2,
};

describe("commerce safety guards", () => {
  it("enforces diet and case-insensitive allergen restrictions", () => {
    expect(isDishAllowed(dish, profile)).toBe(true);
    expect(isDishAllowed({ ...dish, allergens: ["PeAnUt"] }, profile)).toBe(false);
    expect(isDishAllowed({ ...dish, veg_type: "egg" }, profile)).toBe(false);
    expect(isDishAllowed({ ...dish, veg_type: "veg", jain_friendly: false }, { ...profile, diet: "jain" })).toBe(false);
    expect(isDishAllowed({ ...dish, veg_type: "egg" }, { ...profile, diet: "eggetarian" })).toBe(true);
  });

  it("checks IST hours including overnight ranges and the is_open flag", () => {
    const afterMidnightIst = new Date("2026-01-01T21:30:00.000Z");
    const beforeOpenIst = new Date("2026-01-01T16:00:00.000Z");
    expect(isRestaurantOpen(restaurant, afterMidnightIst)).toBe(true);
    expect(isRestaurantOpen(restaurant, beforeOpenIst)).toBe(false);
    expect(isRestaurantOpen({ ...restaurant, is_open: false }, afterMidnightIst)).toBe(false);
    expect(isRestaurantOpen({ ...restaurant, open_hours: "broken" }, afterMidnightIst)).toBe(false);
  });

  it("adds travel time to prep time and computes order progress from elapsed time", () => {
    expect(travelMinutes(12.9716, 77.5946, 12.9716, 77.5946)).toBe(0);
    expect(etaMinutes(12, 12.9716, 77.5946, 12.9716, 77.5946)).toBe(12);
    const placedAt = Date.parse("2026-01-01T00:00:00.000Z");
    const order = {
      placed_at: new Date(placedAt).toISOString(),
      prep_minutes: 10,
      eta_minutes: 15,
      cancelled_at: null,
    };
    expect(computedOrderStatus(order, new Date(placedAt + 30_000))).toBe("PLACED");
    expect(computedOrderStatus(order, new Date(placedAt + 90_000))).toBe("ACCEPTED");
    expect(computedOrderStatus(order, new Date(placedAt + 5 * 60_000))).toBe("PREPARING");
    expect(computedOrderStatus(order, new Date(placedAt + 13 * 60_000))).toBe("OUT_FOR_DELIVERY");
    expect(computedOrderStatus(order, new Date(placedAt + 18 * 60_000))).toBe("DELIVERED");
    expect(computedOrderStatus({ ...order, cancelled_at: new Date().toISOString() })).toBe("CANCELLED");
  });

  it("binds previews to a fresh, unchanged cart and requires high-value confirmation above ₹2,000", () => {
    const preview = {
      cart_id: "cart-1",
      cart_version: 3,
      cart_hash: "cart-hash",
      address_hash: "address-hash",
      total: 2000,
      max_total: 3000,
      expires_at: "2026-01-01T00:05:00.000Z",
      consumed_at: null,
    };
    const currentCheckout = {
      cartId: "cart-1",
      cartVersion: 3,
      cartHash: "cart-hash",
      addressHash: "address-hash",
      total: 2000,
      maxTotal: 3000,
    };

    expect(() => assertPreviewFresh(preview, new Date("2026-01-01T00:04:59.000Z"))).not.toThrow();
    expect(() => assertPreviewFresh({ ...preview, consumed_at: "2026-01-01T00:00:00.000Z" })).toThrow(CommerceError);
    expect(() => assertPreviewFresh(preview, new Date("2026-01-01T00:05:00.000Z"))).toThrow(CommerceError);
    expect(() => assertPreviewMatches(preview, currentCheckout)).not.toThrow();
    expect(() => assertPreviewMatches(preview, { ...currentCheckout, cartVersion: 4 })).toThrow(CommerceError);
    expect(() => assertPreviewMatches(preview, { ...currentCheckout, addressHash: "changed" })).toThrow(CommerceError);
    expect(() => assertHighValueConfirmed(2000, false)).not.toThrow();
    expect(() => assertHighValueConfirmed(2001, false)).toThrow(CommerceError);
    expect(() => assertHighValueConfirmed(2001, true)).not.toThrow();
  });
});
