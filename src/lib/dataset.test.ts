import { describe, expect, it } from "vitest";
import dishes from "../../data/dishes.json";
import intents from "../../data/intents.json";
import restaurants from "../../data/restaurants.json";

describe("starter dataset", () => {
  it("preserves the published restaurant and dish identifiers", () => {
    expect(restaurants).toHaveLength(120);
    expect(dishes).toHaveLength(3000);
    expect(restaurants[0]?.id).toBe("R001");
    expect(dishes[0]?.id).toBe("D0001");
    expect(intents).toHaveLength(40);
  });

  it("references an existing restaurant from every dish", () => {
    const restaurantIds = new Set(restaurants.map((restaurant) => restaurant.id));
    expect(dishes.every((dish) => restaurantIds.has(dish.restaurant_id))).toBe(true);
  });
});
