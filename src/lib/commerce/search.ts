import { getCityCenter } from "@/lib/profile-location";
import type { Profile } from "@/lib/profile-types";
import { etaMinutes, isDishAllowed, isRestaurantOpen } from "./guards";
import type { SearchFilters } from "./schemas";
import type { Dish, Restaurant } from "./types";

export type RestaurantSearchItem = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  price_band: number;
  cheapest_dish_price: number;
  eta_minutes: number;
};

export type SearchFilterCounts = {
  city: number;
  is_open: number;
  open_hours: number;
  cuisine: number;
  min_rating: number;
  diet_compatible: number;
  veg: number;
  price: number;
  eta: number;
};

export type RestaurantSearchResponse = {
  city: string;
  restaurants: RestaurantSearchItem[];
  filter_counts: SearchFilterCounts;
  empty_reason: string | null;
};

function uniqueRestaurantCount(dishes: Dish[]): number {
  return new Set(dishes.map((dish) => dish.restaurant_id)).size;
}

function reasonForEmptyResults(
  city: string,
  filters: SearchFilters,
  counts: SearchFilterCounts,
): string {
  if (counts.city === 0) {
    return `No restaurants are listed in ${city}.`;
  }
  if (counts.is_open === 0) {
    return `All ${counts.city} restaurants in ${city} are marked closed.`;
  }
  if (counts.open_hours === 0) {
    return `All ${counts.is_open} restaurants marked open in ${city} are outside their listed hours in IST right now.`;
  }
  if (counts.cuisine === 0 && filters.cuisine) {
    return `No restaurants currently open in ${city} match the ${filters.cuisine} cuisine filter.`;
  }
  if (counts.min_rating === 0 && filters.minRating !== undefined) {
    return `No currently open restaurants in ${city} meet the ${filters.minRating} rating filter.`;
  }
  if (counts.diet_compatible === 0) {
    return `No currently open restaurants in ${city} have dishes matching your diet and allergen profile.`;
  }
  if (filters.veg && counts.veg === 0) {
    return `No currently open restaurants in ${city} have vegetarian dishes matching your restrictions.`;
  }
  if (filters.maxPrice !== undefined && counts.price === 0) {
    const diet = filters.veg ? "Vegetarian" : "Compatible";
    return `${diet} dishes are available in ${city}, but none are priced at or under ₹${filters.maxPrice}.`;
  }
  if (filters.maxEtaMinutes !== undefined && counts.eta === 0) {
    return `No matching restaurants in ${city} can meet the ${filters.maxEtaMinutes}-minute ETA filter.`;
  }
  return `No restaurants in ${city} match all selected filters.`;
}

export function filterRestaurantSearch(
  restaurants: Restaurant[],
  dishes: Dish[],
  profile: Profile,
  filters: SearchFilters,
  now = new Date(),
): RestaurantSearchResponse {
  const city = filters.city ?? profile.city;
  const cityRestaurants = restaurants.filter((restaurant) => restaurant.city === city);
  const openFlagRestaurants = cityRestaurants.filter((restaurant) => restaurant.is_open);
  const openNowRestaurants = openFlagRestaurants.filter((restaurant) =>
    isRestaurantOpen(restaurant, now),
  );
  const cuisineRestaurants = filters.cuisine
    ? openNowRestaurants.filter((restaurant) =>
      restaurant.cuisine.toLowerCase().includes(filters.cuisine!.toLowerCase()),
    )
    : openNowRestaurants;
  const ratingRestaurants = filters.minRating !== undefined
    ? cuisineRestaurants.filter((restaurant) => restaurant.rating >= filters.minRating!)
    : cuisineRestaurants;
  const restaurantById = new Map(ratingRestaurants.map((restaurant) => [restaurant.id, restaurant]));
  const compatibleDishes = dishes.filter((dish) =>
    restaurantById.has(dish.restaurant_id) && isDishAllowed(dish, profile),
  );
  const vegDishes = compatibleDishes.filter((dish) => dish.veg_type === "veg");
  const selectedDishes = filters.veg ? vegDishes : compatibleDishes;
  const priceDishes = filters.maxPrice !== undefined
    ? selectedDishes.filter((dish) => dish.price <= filters.maxPrice!)
    : selectedDishes;
  const cityCenter = getCityCenter(city);
  const origin = city === profile.city
    ? { lat: profile.lat, lng: profile.lng }
    : cityCenter;
  const dishesByRestaurant = new Map<string, Dish[]>();
  for (const dish of priceDishes) {
    const current = dishesByRestaurant.get(dish.restaurant_id) ?? [];
    current.push(dish);
    dishesByRestaurant.set(dish.restaurant_id, current);
  }

  const resultRows = [...dishesByRestaurant.entries()].flatMap(([restaurantId, matchingDishes]) => {
    const restaurant = restaurantById.get(restaurantId);
    if (!restaurant) {
      return [];
    }
    const eta = Math.min(...matchingDishes.map((dish) =>
      etaMinutes(dish.prep_minutes, origin.lat, origin.lng, restaurant.lat, restaurant.lng),
    ));
    if (filters.maxEtaMinutes !== undefined && eta > filters.maxEtaMinutes) {
      return [];
    }
    return [{
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      rating: restaurant.rating,
      open_hours: restaurant.open_hours,
      price_band: restaurant.price_band,
      cheapest_dish_price: Math.min(...matchingDishes.map((dish) => dish.price)),
      eta_minutes: eta,
    }];
  });

  const counts: SearchFilterCounts = {
    city: cityRestaurants.length,
    is_open: openFlagRestaurants.length,
    open_hours: openNowRestaurants.length,
    cuisine: cuisineRestaurants.length,
    min_rating: ratingRestaurants.length,
    diet_compatible: uniqueRestaurantCount(compatibleDishes),
    veg: uniqueRestaurantCount(vegDishes),
    price: uniqueRestaurantCount(priceDishes),
    eta: resultRows.length,
  };

  return {
    city,
    restaurants: resultRows,
    filter_counts: counts,
    empty_reason: resultRows.length === 0 ? reasonForEmptyResults(city, filters, counts) : null,
  };
}
