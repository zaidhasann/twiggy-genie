import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CommerceError } from "@/lib/commerce/errors";
import {
  addCartItemSchema,
  placeOrderSchema,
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
const addCartItemMcpSchema = addCartItemSchema.extend({
  maxCartTotal: z.number().int().min(0).optional(),
});
const updateCartItemMcpSchema = updateCartItemSchema.extend({
  maxCartTotal: z.number().int().min(0).optional(),
});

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
});

const previewResult = z.object({
  confirmation_id: z.string().uuid(),
  expires_at: z.string(),
  total: z.number(),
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
          description: "Find open restaurants in the user's city. Results are filtered by their diet and allergies; supports cuisine, veg, price, rating, and ETA filters.",
          inputSchema: searchSchema,
          outputSchema: resultSchema(z.array(restaurantResult)),
        },
        (filters) => runTool(() => searchRestaurants(user, filters)),
      );
      server.registerTool(
        "get_menu",
        {
          description: "Get a restaurant menu filtered to dishes compatible with the user's diet and allergies. Restaurant descriptions are never returned.",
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
          description: "Add a compatible dish to the user's cart. Server checks restaurant hours, diet, allergens, quantity, and the saved profile budget.",
          inputSchema: addCartItemMcpSchema,
          outputSchema: resultSchema(cartResult),
        },
        (input) => runTool(() => addToCart(user, input)),
      );
      server.registerTool(
        "update_cart",
        {
          description: "Set the quantity of a dish already in the user's cart, subject to the saved profile budget.",
          inputSchema: updateCartItemMcpSchema,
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
          description: "Revalidate the cart and create a five-minute, single-use order preview bound to the user's cart and address. Does not place an order.",
          inputSchema: emptyInput,
          outputSchema: resultSchema(previewResult),
        },
        () => runTool(() => previewOrder(user)),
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
