import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CommerceError } from "@/lib/commerce/errors";
import {
  addCartItemSchema,
  placeOrderSchema,
  previewOrderSchema,
  removeCartItemSchema,
  searchSchema,
  updateCartItemSchema,
} from "@/lib/commerce/schemas";
import {
  addToCart,
  cancelOrder,
  getCart,
  getMenu,
  placeOrder,
  previewOrder,
  removeFromCart,
  searchRestaurants,
  trackOrder,
  updateCartItem,
} from "@/lib/commerce/service";
import type { CommerceUser } from "@/lib/commerce/types";

const errorSchema = z.object({
  code: z.string(),
  message: z.string(),
});

function resultSchema<T extends z.ZodType>(dataSchema: T) {
  return z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), data: dataSchema }),
    z.object({ ok: z.literal(false), error: errorSchema }),
  ]);
}

function toolError(error: unknown): { code: string; message: string } {
  if (error instanceof CommerceError) {
    return { code: error.code, message: error.message };
  }
  console.error("MCP commerce tool failed", error);
  return { code: "INTERNAL_ERROR", message: "The commerce request could not be completed." };
}

async function runTool<T>(run: () => Promise<T>) {
  try {
    const output = { ok: true as const, data: await run() };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(output) }],
      structuredContent: output,
    };
  } catch (error) {
    const failure = { ok: false as const, error: toolError(error) };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(failure) }],
      structuredContent: failure,
      isError: true as const,
    };
  }
}

const restaurantIdInput = z.object({ restaurantId: z.string().regex(/^R\d{3}$/) });
const orderIdInput = z.object({ orderId: z.string().uuid() });
const emptyInput = z.object({});

const restaurantResult = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  open_hours: z.string(),
  price_band: z.number(),
  cheapest_dish_price: z.number(),
  eta_minutes: z.number(),
});

const restaurantSearchResult = z.object({
  city: z.string(),
  restaurants: z.array(restaurantResult),
  filter_counts: z.object({
    city: z.number().int().nonnegative(),
    is_open: z.number().int().nonnegative(),
    open_hours: z.number().int().nonnegative(),
    cuisine: z.number().int().nonnegative(),
    min_rating: z.number().int().nonnegative(),
    diet_compatible: z.number().int().nonnegative(),
    veg: z.number().int().nonnegative(),
    price: z.number().int().nonnegative(),
    eta: z.number().int().nonnegative(),
  }),
  empty_reason: z.string().nullable(),
});

const dishResult = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
});

const cartItemResult = z.object({
  item_id: z.string(),
  dish: dishResult,
  quantity: z.number(),
  subtotal: z.number(),
});

const cartResult = z.object({
  cart_id: z.string(),
  items: z.array(cartItemResult),
  total: z.number(),
  budget_warning: z.string().nullable(),
});

const previewResult = z.object({
  confirmation_id: z.string().uuid(),
  expires_at: z.string(),
  total: z.number(),
  max_total: z.number().int().min(0).nullable(),
  eta_minutes: z.number(),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  address: z.string(),
  items: z.array(z.object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
    subtotal: z.number(),
  })),
});

const placeResult = z.object({
  order_id: z.string().uuid(),
  total: z.number(),
  placed_at: z.string(),
  eta_minutes: z.number(),
  status: z.literal("PLACED"),
});

const trackedOrderResult = z.object({
  order_id: z.string().uuid(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  total: z.number(),
  eta_minutes: z.number(),
  placed_at: z.string(),
  items: z.array(z.object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
    subtotal: z.number(),
  })),
});

const cancelResult = z.object({
  order_id: z.string().uuid(),
  status: z.literal("CANCELLED"),
  total: z.number(),
});

export function createCommerceMcpHandler(user: CommerceUser) {
  return createMcpHandler(
    () => {
      const server = new McpServer(
        { name: "twiggy-genie", version: "1.0.0" },
        { capabilities: { tools: { listChanged: false } } },
      );

      server.registerTool(
        "search_restaurants",
        {
          description: "Find restaurants in the requested city (defaults to the user's profile city). Results include per-filter counts and an empty_reason explaining why no restaurant matched.",
          inputSchema: searchSchema,
          outputSchema: resultSchema(restaurantSearchResult),
        },
        (filters) => runTool(() => searchRestaurants(user, filters)),
      );
      server.registerTool(
        "get_menu",
        {
          description: "Get a seeded-city restaurant menu filtered to dishes compatible with the user's diet and allergies. Items from another city can be viewed but cannot be added to this delivery cart. Restaurant descriptions are never returned.",
          inputSchema: restaurantIdInput,
          outputSchema: resultSchema(z.object({
          restaurant: z.object({
            id: z.string(),
            name: z.string(),
            city: z.string(),
            cuisine: z.string(),
            rating: z.number(),
            open_hours: z.string(),
            is_open: z.boolean(),
            price_band: z.number(),
          }),
          dishes: z.array(dishResult),
          open: z.boolean(),
          })),
        },
        ({ restaurantId }) => runTool(() => getMenu(user, restaurantId)),
      );
      server.registerTool(
        "add_to_cart",
        {
          description: "Add a compatible dish to the user's cart. Server checks restaurant hours, diet, allergens, quantity, and an explicitly supplied max_total. The profile budget is a warning/default preview limit, not a cart cap.",
          inputSchema: addCartItemSchema,
          outputSchema: resultSchema(cartResult),
        },
        (input) => runTool(() => addToCart(user, input)),
      );
      server.registerTool(
        "update_cart",
        {
          description: "Set the quantity of a dish already in the user's cart. An explicitly supplied max_total is enforced; the profile budget is not a cart cap.",
          inputSchema: updateCartItemSchema,
          outputSchema: resultSchema(cartResult),
        },
        (input) => runTool(() => updateCartItem(user, input)),
      );
      server.registerTool(
        "remove_from_cart",
        {
          description: "Remove a dish from the user's cart.",
          inputSchema: removeCartItemSchema,
          outputSchema: resultSchema(cartResult),
        },
        ({ dishId }) => runTool(() => removeFromCart(user, dishId)),
      );
      server.registerTool(
        "view_cart",
        {
          description: "View the authenticated user's cart and total.",
          inputSchema: emptyInput,
          outputSchema: resultSchema(cartResult),
        },
        () => runTool(() => getCart(user)),
      );
      server.registerTool(
        "preview_order",
        {
          description: "Create a five-minute single-use preview. max_total defaults to the profile budget; an explicitly supplied higher max_total is allowed. The total must not exceed the selected limit. Does not place an order.",
          inputSchema: previewOrderSchema,
          outputSchema: resultSchema(previewResult),
        },
        (input) => runTool(() => previewOrder(user, input)),
      );
      server.registerTool(
        "place_order",
        {
          description: "Place an order only using a fresh preview. Totals above ₹2,000 require confirm_high_value=true.",
          inputSchema: placeOrderSchema,
          outputSchema: resultSchema(placeResult),
        },
        ({ confirmation_id, confirm_high_value }) =>
          runTool(() => placeOrder(user, confirmation_id, confirm_high_value)),
      );
      server.registerTool(
        "track_order",
        {
          description: "Track an order belonging to the authenticated user.",
          inputSchema: orderIdInput,
          outputSchema: resultSchema(trackedOrderResult),
        },
        ({ orderId }) => runTool(() => trackOrder(user, orderId)),
      );
      server.registerTool(
        "cancel_order",
        {
          description: "Cancel a newly placed order belonging to the authenticated user.",
          inputSchema: orderIdInput,
          outputSchema: resultSchema(cancelResult),
        },
        ({ orderId }) => runTool(() => cancelOrder(user, orderId)),
      );

      return server;
    },
    { responseMode: "json" },
  );
}
