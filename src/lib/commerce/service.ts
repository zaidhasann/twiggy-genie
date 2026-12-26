import "server-only";

import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { CommerceError } from "./errors";
import { assertCartWithinLimit, effectiveCartLimit } from "./cart-budget";
import { etaMinutes, isDishAllowed, isRestaurantOpen } from "./guards";
import { computedOrderStatus } from "./order-status";
import {
  assertHighValueConfirmed,
  assertPreviewFresh,
  assertPreviewMatches,
  type PreviewSnapshot,
} from "./order-guards";
import type { AddCartItemInput, SearchFilters, UpdateCartItemInput } from "./schemas";
import type {
  CartItemRow,
  CartItemView,
  CartRow,
  CartView,
  CommerceUser,
  Dish,
  OrderRow,
  Restaurant,
} from "./types";

const SAFE_RESTAURANT_COLUMNS =
  "id, name, city, cuisine, lat, lng, rating, open_hours, is_open, price_band";

function requireProfile(user: CommerceUser): void {
  if (!user.profile) {
    throw new CommerceError("Complete your profile before ordering.", 409, "PROFILE_REQUIRED");
  }
}

function addressHash(user: CommerceUser): string {
  const { city, address, lat, lng } = user.profile;
  return createHash("sha256").update(JSON.stringify({ city, address, lat, lng })).digest("hex");
}

function cartHash(items: CartItemView[]): string {
  const stableItems = items
    .map(({ dish, quantity }) => ({
      dish_id: dish.id,
      quantity,
      unit_price: dish.price,
    }))
    .sort((left, right) => left.dish_id.localeCompare(right.dish_id));
  return createHash("sha256").update(JSON.stringify(stableItems)).digest("hex");
}

function dataError(action: string, error: { message: string }): Error {
  return new Error(`${action}: ${error.message}`);
}

async function getCartRow(userId: string): Promise<CartRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("carts")
    .select("id, user_id, version")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw dataError("Could not load cart", error);
  }
  if (data) {
    return data as CartRow;
  }

  const { data: created, error: createError } = await supabase
    .from("carts")
    .insert({ user_id: userId })
    .select("id, user_id, version")
    .single();

  if (createError?.code === "23505") {
    const { data: raced, error: raceError } = await supabase
      .from("carts")
      .select("id, user_id, version")
      .eq("user_id", userId)
      .single();
    if (raceError || !raced) {
      throw dataError("Could not load concurrently created cart", raceError ?? createError);
    }
    return raced as CartRow;
  }
  if (createError || !created) {
    throw dataError("Could not create cart", createError ?? { message: "No cart was returned." });
  }
  return created as CartRow;
}

async function getCartItemRows(userId: string, cartId: string): Promise<CartItemRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("cart_items")
    .select("id, cart_id, user_id, dish_id, quantity")
    .eq("user_id", userId)
    .eq("cart_id", cartId);

  if (error) {
    throw dataError("Could not load cart items", error);
  }
  return (data ?? []) as CartItemRow[];
}

async function getDishesByIds(dishIds: string[]): Promise<Map<string, Dish>> {
  if (dishIds.length === 0) {
    return new Map();
  }
  const { data, error } = await getSupabaseAdmin()
    .from("dishes")
    .select("*")
    .in("id", dishIds);

  if (error) {
    throw dataError("Could not load dishes", error);
  }
  return new Map(((data ?? []) as Dish[]).map((dish) => [dish.id, dish]));
}

async function getRestaurant(restaurantId: string): Promise<Restaurant | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("restaurants")
    .select(SAFE_RESTAURANT_COLUMNS)
    .eq("id", restaurantId)
    .maybeSingle();

  if (error) {
    throw dataError("Could not load restaurant", error);
  }
  return (data as Restaurant | null) ?? null;
}

async function getCartContents(user: CommerceUser): Promise<{
  cart: CartRow;
  items: CartItemView[];
  total: number;
}> {
  const cart = await getCartRow(user.id);
  const rows = await getCartItemRows(user.id, cart.id);
  const dishes = await getDishesByIds(rows.map((row) => row.dish_id));
  const items = rows.map((row) => {
    const dish = dishes.get(row.dish_id);
    if (!dish) {
      throw new CommerceError("A dish in your cart is no longer available.", 409, "DISH_UNAVAILABLE");
    }
    return {
      item_id: row.id,
      dish,
      quantity: row.quantity,
      subtotal: dish.price * row.quantity,
    };
  });
  return { cart, items, total: items.reduce((sum, item) => sum + item.subtotal, 0) };
}

function assertDishAllowed(dish: Dish, user: CommerceUser): void {
  if (!isDishAllowed(dish, user.profile)) {
    throw new CommerceError(
      `${dish.name} does not match your diet or allergy restrictions.`,
      422,
      "DISH_RESTRICTION",
    );
  }
}

async function validateDishAndRestaurant(dish: Dish, user: CommerceUser): Promise<Restaurant> {
  assertDishAllowed(dish, user);
  const restaurant = await getRestaurant(dish.restaurant_id);
  if (!restaurant || restaurant.city !== user.profile.city) {
    throw new CommerceError("This dish is not available in your city.", 404, "DISH_UNAVAILABLE");
  }
  if (!isRestaurantOpen(restaurant)) {
    throw new CommerceError("This restaurant is closed right now.", 409, "RESTAURANT_CLOSED");
  }
  return restaurant;
}

async function validateCart(user: CommerceUser): Promise<{
  cart: CartRow;
  items: CartItemView[];
  total: number;
  restaurant: Restaurant;
  prepMinutes: number;
  etaMinutes: number;
}> {
  requireProfile(user);
  const contents = await getCartContents(user);
  if (contents.items.length === 0) {
    throw new CommerceError("Your cart is empty.", 409, "CART_EMPTY");
  }
  assertCartWithinLimit(contents.total, user.profile.budget ?? undefined);

  const restaurantIds = new Set(contents.items.map((item) => item.dish.restaurant_id));
  if (restaurantIds.size !== 1) {
    throw new CommerceError("All items in a cart must come from one restaurant.", 409, "MULTIPLE_RESTAURANTS");
  }

  const [restaurantId] = restaurantIds;
  const restaurant = await getRestaurant(restaurantId!);
  if (!restaurant || restaurant.city !== user.profile.city) {
    throw new CommerceError("This restaurant is not available in your city.", 404, "RESTAURANT_UNAVAILABLE");
  }
  if (!isRestaurantOpen(restaurant)) {
    throw new CommerceError("This restaurant is closed right now.", 409, "RESTAURANT_CLOSED");
  }

  for (const item of contents.items) {
    assertDishAllowed(item.dish, user);
  }

  const prepMinutes = Math.max(...contents.items.map((item) => item.dish.prep_minutes));
  const eta = etaMinutes(
    prepMinutes,
    user.profile.lat,
    user.profile.lng,
    restaurant.lat,
    restaurant.lng,
  );
  return { ...contents, restaurant, prepMinutes, etaMinutes: eta };
}

export async function searchRestaurants(
  user: CommerceUser,
  filters: SearchFilters,
): Promise<Array<{
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  price_band: number;
  cheapest_dish_price: number;
  eta_minutes: number;
}>> {
  requireProfile(user);
  let query = getSupabaseAdmin()
    .from("restaurants")
    .select(SAFE_RESTAURANT_COLUMNS)
    .eq("city", user.profile.city)
    .eq("is_open", true);
  if (filters.cuisine) {
    query = query.ilike("cuisine", `%${filters.cuisine}%`);
  }
  if (filters.minRating !== undefined) {
    query = query.gte("rating", filters.minRating);
  }
  const { data: restaurantRows, error: restaurantError } = await query;
  if (restaurantError) {
    throw dataError("Could not search restaurants", restaurantError);
  }

  const restaurants = ((restaurantRows ?? []) as Restaurant[]).filter((restaurant) =>
    isRestaurantOpen(restaurant),
  );
  if (restaurants.length === 0) {
    return [];
  }
  const { data: dishRows, error: dishError } = await getSupabaseAdmin()
    .from("dishes")
    .select("*")
    .in("restaurant_id", restaurants.map((restaurant) => restaurant.id));
  if (dishError) {
    throw dataError("Could not search menus", dishError);
  }

  const dishesByRestaurant = new Map<string, Dish[]>();
  for (const dish of (dishRows ?? []) as Dish[]) {
    if (
      !isDishAllowed(dish, user.profile) ||
      (filters.veg && dish.veg_type !== "veg") ||
      (filters.maxPrice !== undefined && dish.price > filters.maxPrice)
    ) {
      continue;
    }
    const current = dishesByRestaurant.get(dish.restaurant_id) ?? [];
    current.push(dish);
    dishesByRestaurant.set(dish.restaurant_id, current);
  }

  return restaurants.flatMap((restaurant) => {
    const matchingDishes = dishesByRestaurant.get(restaurant.id) ?? [];
    if (matchingDishes.length === 0) {
      return [];
    }
    const etaForDish = (dish: Dish) => etaMinutes(
      dish.prep_minutes,
      user.profile.lat,
      user.profile.lng,
      restaurant.lat,
      restaurant.lng,
    );
    const eta = Math.min(...matchingDishes.map(etaForDish));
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
}

export async function getMenu(
  user: CommerceUser,
  restaurantId: string,
): Promise<{ restaurant: Omit<Restaurant, "lat" | "lng">; dishes: Dish[]; open: boolean }> {
  requireProfile(user);
  const restaurant = await getRestaurant(restaurantId);
  if (!restaurant || restaurant.city !== user.profile.city) {
    throw new CommerceError("Restaurant not found in your city.", 404, "RESTAURANT_NOT_FOUND");
  }
  const { data, error } = await getSupabaseAdmin()
    .from("dishes")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("price", { ascending: true });

  if (error) {
    throw dataError("Could not load menu", error);
  }
  const dishes = ((data ?? []) as Dish[]).filter((dish) => isDishAllowed(dish, user.profile));
  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      rating: restaurant.rating,
      open_hours: restaurant.open_hours,
      is_open: restaurant.is_open,
      price_band: restaurant.price_band,
    },
    dishes,
    open: isRestaurantOpen(restaurant),
  };
}

export async function getCart(user: CommerceUser): Promise<CartView> {
  const { cart, items, total } = await getCartContents(user);
  return { cart_id: cart.id, items, total };
}

export async function addToCart(
  user: CommerceUser,
  input: AddCartItemInput & { maxCartTotal?: number },
): Promise<CartView> {
  requireProfile(user);
  const { data: dishData, error: dishError } = await getSupabaseAdmin()
    .from("dishes")
    .select("*")
    .eq("id", input.dishId)
    .maybeSingle();
  if (dishError) {
    throw dataError("Could not load dish", dishError);
  }
  if (!dishData) {
    throw new CommerceError("Dish not found.", 404, "DISH_NOT_FOUND");
  }
  const dish = dishData as Dish;
  await validateDishAndRestaurant(dish, user);

  const cart = await getCartRow(user.id);
  const currentItems = await getCartItemRows(user.id, cart.id);
  const currentDishes = await getDishesByIds(currentItems.map((item) => item.dish_id));
  const currentTotal = currentItems.reduce((total, item) => {
    const currentDish = currentDishes.get(item.dish_id);
    if (!currentDish) {
      throw new CommerceError("A dish in your cart is no longer available.", 409, "DISH_UNAVAILABLE");
    }
    return total + currentDish.price * item.quantity;
  }, 0);
  const currentRestaurantIds = new Set(
    currentItems.map((item) => currentDishes.get(item.dish_id)?.restaurant_id).filter(Boolean),
  );
  if (currentRestaurantIds.size > 0 && !currentRestaurantIds.has(dish.restaurant_id)) {
    throw new CommerceError("Clear your cart before adding items from another restaurant.", 409, "CART_RESTAURANT_MISMATCH");
  }

  const existing = currentItems.find((item) => item.dish_id === dish.id);
  const nextQuantity = (existing?.quantity ?? 0) + input.quantity;
  if (nextQuantity > 99) {
    throw new CommerceError("A dish quantity cannot exceed 99.", 400, "QUANTITY_LIMIT");
  }
  assertCartWithinLimit(
    currentTotal + dish.price * input.quantity,
    effectiveCartLimit(user.profile.budget, input.maxCartTotal),
  );
  const mutation = existing
    ? getSupabaseAdmin()
        .from("cart_items")
        .update({ quantity: nextQuantity })
        .eq("id", existing.id)
        .eq("cart_id", cart.id)
        .eq("user_id", user.id)
    : getSupabaseAdmin()
        .from("cart_items")
        .insert({
          cart_id: cart.id,
          user_id: user.id,
          dish_id: dish.id,
          quantity: nextQuantity,
        });
  const { error } = await mutation;
  if (error) {
    throw dataError("Could not update cart", error);
  }
  return getCart(user);
}

export async function updateCartItem(
  user: CommerceUser,
  input: UpdateCartItemInput & { maxCartTotal?: number },
): Promise<CartView> {
  requireProfile(user);
  const cart = await getCartRow(user.id);
  const currentItems = await getCartItemRows(user.id, cart.id);
  const item = currentItems.find((candidate) => candidate.dish_id === input.dishId);
  if (!item) {
    throw new CommerceError("Dish is not in your cart.", 404, "CART_ITEM_NOT_FOUND");
  }

  const dishes = await getDishesByIds(currentItems.map((cartItem) => cartItem.dish_id));
  const dish = dishes.get(item.dish_id);
  if (!dish) {
    throw new CommerceError("Dish is no longer available.", 409, "DISH_UNAVAILABLE");
  }
  await validateDishAndRestaurant(dish, user);
  const currentTotal = currentItems.reduce((total, cartItem) => {
    const currentDish = dishes.get(cartItem.dish_id);
    if (!currentDish) {
      throw new CommerceError("A dish in your cart is no longer available.", 409, "DISH_UNAVAILABLE");
    }
    const quantity = cartItem.id === item.id ? input.quantity : cartItem.quantity;
    return total + currentDish.price * quantity;
  }, 0);
  assertCartWithinLimit(
    currentTotal,
    effectiveCartLimit(user.profile.budget, input.maxCartTotal),
  );

  const { error } = await getSupabaseAdmin()
    .from("cart_items")
    .update({ quantity: input.quantity })
    .eq("id", item.id)
    .eq("cart_id", cart.id)
    .eq("user_id", user.id);
  if (error) {
    throw dataError("Could not update cart item", error);
  }
  return getCart(user);
}

export async function removeFromCart(user: CommerceUser, dishId: string): Promise<CartView> {
  const cart = await getCartRow(user.id);
  const { data, error } = await getSupabaseAdmin()
    .from("cart_items")
    .delete()
    .eq("cart_id", cart.id)
    .eq("user_id", user.id)
    .eq("dish_id", dishId)
    .select("id");
  if (error) {
    throw dataError("Could not remove cart item", error);
  }
  if (!data || data.length === 0) {
    throw new CommerceError("Dish is not in your cart.", 404, "CART_ITEM_NOT_FOUND");
  }
  return getCart(user);
}

export async function previewOrder(user: CommerceUser) {
  const validated = await validateCart(user);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const hash = cartHash(validated.items);
  const { data, error } = await getSupabaseAdmin()
    .from("previews")
    .insert({
      user_id: user.id,
      cart_id: validated.cart.id,
      cart_version: validated.cart.version,
      cart_hash: hash,
      address_hash: addressHash(user),
      total: validated.total,
      expires_at: expiresAt,
    })
    .select("confirmation_id, expires_at")
    .single();
  if (error || !data) {
    throw dataError("Could not create order preview", error ?? { message: "No preview was returned." });
  }

  return {
    confirmation_id: data.confirmation_id as string,
    expires_at: data.expires_at as string,
    total: validated.total,
    eta_minutes: validated.etaMinutes,
    restaurant: {
      id: validated.restaurant.id,
      name: validated.restaurant.name,
    },
    address: user.profile.address,
    items: validated.items.map((item) => ({
      dish_id: item.dish.id,
      name: item.dish.name,
      quantity: item.quantity,
      unit_price: item.dish.price,
      subtotal: item.subtotal,
    })),
  };
}

export async function placeOrder(
  user: CommerceUser,
  confirmationId: string,
  confirmHighValue: boolean,
) {
  requireProfile(user);
  const { data: previewData, error: previewError } = await getSupabaseAdmin()
    .from("previews")
    .select("*")
    .eq("confirmation_id", confirmationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (previewError) {
    throw dataError("Could not load order preview", previewError);
  }
  if (!previewData) {
    throw new CommerceError("Preview not found for this user.", 404, "PREVIEW_NOT_FOUND");
  }
  const preview = previewData as PreviewSnapshot;
  assertPreviewFresh(preview);

  const validated = await validateCart(user);
  assertPreviewMatches(preview, {
    cartId: validated.cart.id,
    cartVersion: validated.cart.version,
    cartHash: cartHash(validated.items),
    addressHash: addressHash(user),
    total: validated.total,
  });
  assertHighValueConfirmed(validated.total, confirmHighValue);

  const orderItems = validated.items.map((item) => ({
    dish_id: item.dish.id,
    name: item.dish.name,
    quantity: item.quantity,
    unit_price: item.dish.price,
    subtotal: item.subtotal,
  }));
  const { data, error } = await getSupabaseAdmin().rpc("consume_order_preview", {
    p_confirmation_id: confirmationId,
    p_user_id: user.id,
    p_cart_id: validated.cart.id,
    p_cart_version: validated.cart.version,
    p_cart_hash: cartHash(validated.items),
    p_address_hash: addressHash(user),
    p_total: validated.total,
    p_items: orderItems,
    p_city: user.profile.city,
    p_address: user.profile.address,
    p_lat: user.profile.lat,
    p_lng: user.profile.lng,
    p_restaurant_id: validated.restaurant.id,
    p_prep_minutes: validated.prepMinutes,
    p_eta_minutes: validated.etaMinutes,
    p_confirm_high_value: confirmHighValue,
  });
  if (error) {
    if (error.message.includes("HIGH_VALUE_CONFIRMATION_REQUIRED")) {
      throw new CommerceError("Orders over ₹2,000 need explicit high-value confirmation.", 409, "HIGH_VALUE_CONFIRMATION_REQUIRED");
    }
    if (error.message.includes("PREVIEW_")) {
      throw new CommerceError("Your preview is no longer valid. Create a new preview.", 409, "PREVIEW_CONTENT_CHANGED");
    }
    throw dataError("Could not place order", error);
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (!result) {
    throw new Error("Order creation returned no result.");
  }
  return {
    order_id: result.order_id as string,
    total: result.total as number,
    placed_at: result.placed_at as string,
    eta_minutes: result.eta_minutes as number,
    status: "PLACED" as const,
  };
}

export async function trackOrder(user: CommerceUser, orderId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    throw dataError("Could not load order", error);
  }
  if (!data) {
    throw new CommerceError("Order not found.", 404, "ORDER_NOT_FOUND");
  }
  const order = data as OrderRow;
  return {
    order_id: order.id,
    status: computedOrderStatus(order),
    total: order.total,
    eta_minutes: order.eta_minutes,
    placed_at: order.placed_at,
    items: order.items,
  };
}

export async function cancelOrder(user: CommerceUser, orderId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    throw dataError("Could not load order", error);
  }
  if (!data) {
    throw new CommerceError("Order not found.", 404, "ORDER_NOT_FOUND");
  }
  const order = data as OrderRow;
  if (computedOrderStatus(order) !== "PLACED") {
    throw new CommerceError("Only newly placed orders can be cancelled.", 409, "ORDER_NOT_CANCELLABLE");
  }

  const { data: updated, error: updateError } = await getSupabaseAdmin()
    .from("orders")
    .update({ status: "CANCELLED", cancelled_at: new Date().toISOString() })
    .eq("id", order.id)
    .eq("user_id", user.id)
    .is("cancelled_at", null)
    .select("id, total, cancelled_at")
    .maybeSingle();
  if (updateError) {
    throw dataError("Could not cancel order", updateError);
  }
  if (!updated) {
    throw new CommerceError("Order is no longer cancellable.", 409, "ORDER_NOT_CANCELLABLE");
  }
  return { order_id: updated.id as string, status: "CANCELLED" as const, total: updated.total as number };
}
