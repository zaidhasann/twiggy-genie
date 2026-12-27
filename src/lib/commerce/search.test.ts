import { describe, expect, it } from "vitest";
import dishesData from "../../../data/dishes.json";
import restaurantsData from "../../../data/restaurants.json";
import type { Dish, Restaurant } from "./types";
import { filterRestaurantSearch } from "./search";

const restaurants = restaurantsData as Restaurant[];
const dishes = dishesData as Dish[];
const bengaluruNonvegProfile = {
  user_id: "00000000-0000-4000-8000-000000000001",
  city: "Bengaluru" as const,
  address: "Bengaluru city centre",
  lat: 12.9716,
  lng: 77.5946,
  diet: "nonveg" as const,
  allergens: [],
  budget: 500,
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("seeded restaurant search", () => {
  it("finds Bengaluru vegetarian dishes under ₹500 during listed opening hours", () => {
    const result = filterRestaurantSearch(
      restaurants,
      dishes,
      bengaluruNonvegProfile,
      { city: "Bengaluru", veg: true, maxPrice: 500 },
      new Date("2026-12-27T05:00:00.000Z"),
    );

    expect(result.filter_counts).toMatchObject({
      city: 20,
      is_open: 18,
      open_hours: 18,
      cuisine: 18,
      min_rating: 18,
      veg: 18,
      price: 18,
      eta: 18,
    });
    expect(result.restaurants).toHaveLength(18);
    expect(result.empty_reason).toBeNull();
  });

  it("explains that all flagged-open Bengaluru restaurants are outside IST hours at 00:20", () => {
    const result = filterRestaurantSearch(
      restaurants,
      dishes,
      bengaluruNonvegProfile,
      { city: "Bengaluru", veg: true, maxPrice: 500 },
      new Date("2026-12-26T18:50:00.000Z"),
    );

    expect(result.filter_counts).toMatchObject({
      city: 20,
      is_open: 18,
      open_hours: 0,
      veg: 0,
      price: 0,
    });
    expect(result.restaurants).toEqual([]);
    expect(result.empty_reason).toContain("outside their listed hours in IST right now");
  });

  it("uses an explicitly requested city instead of the profile city", () => {
    const result = filterRestaurantSearch(
      restaurants,
      dishes,
      bengaluruNonvegProfile,
      { city: "Mumbai", veg: true, maxPrice: 500 },
      new Date("2026-12-27T05:00:00.000Z"),
    );

    expect(result.city).toBe("Mumbai");
    expect(result.restaurants.length).toBeGreaterThan(0);
    expect(result.restaurants.every((restaurant) => restaurant.city === "Mumbai")).toBe(true);
  });
});
