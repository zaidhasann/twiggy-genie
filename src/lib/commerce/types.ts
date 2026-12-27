import type { AuthUser } from "@/lib/auth";

export type CommerceUser = AuthUser & {
  profile: NonNullable<AuthUser["profile"]>;
};

export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

export type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

export type CartRow = {
  id: string;
  user_id: string;
  version: number;
};

export type CartItemRow = {
  id: string;
  cart_id: string;
  user_id: string;
  dish_id: string;
  quantity: number;
};

export type CartItemView = {
  item_id: string;
  dish: Dish;
  quantity: number;
  subtotal: number;
};

export type CartView = {
  cart_id: string;
  items: CartItemView[];
  total: number;
  budget_warning: string | null;
};

export type OrderRow = {
  id: string;
  user_id: string;
  cart_id: string;
  items: Array<{ dish_id: string; name: string; quantity: number; unit_price: number; subtotal: number }>;
  total: number;
  city: string;
  address: string;
  lat: number;
  lng: number;
  restaurant_id: string;
  prep_minutes: number;
  eta_minutes: number;
  status: string;
  placed_at: string;
  cancelled_at: string | null;
};
