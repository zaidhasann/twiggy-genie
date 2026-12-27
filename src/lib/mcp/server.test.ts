import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const commerceMocks = vi.hoisted(() => ({
  addToCart: vi.fn(),
  cancelOrder: vi.fn(),
  getCart: vi.fn(),
  getMenu: vi.fn(),
  placeOrder: vi.fn(),
  previewOrder: vi.fn(),
  removeFromCart: vi.fn(),
  searchRestaurants: vi.fn(),
  trackOrder: vi.fn(),
  updateCartItem: vi.fn(),
}));

vi.mock("@/lib/commerce/service", () => commerceMocks);

import { createCommerceMcpHandler } from "./server";
import type { CommerceUser } from "@/lib/commerce/types";

const user: CommerceUser = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "mcp-test@twiggy.local",
  is_eval: true,
  profile: {
    user_id: "00000000-0000-4000-8000-000000000001",
    city: "Bengaluru",
    address: "City centre",
    lat: 12.9716,
    lng: 77.5946,
    diet: "veg",
    allergens: [],
    budget: null,
    updated_at: "2026-01-01T00:00:00.000Z",
  },
};

describe("stateless MCP handler", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("serves the tool catalog and validates tool inputs over Streamable HTTP", async () => {
    const handler = createCommerceMcpHandler(user);
    const transport = new StreamableHTTPClientTransport(new URL("http://test.local/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    });
    const client = new Client(
      { name: "twiggy-test", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );

    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "place_order",
        "preview_order",
        "remove_from_cart",
        "search_restaurants",
        "track_order",
        "update_cart",
        "view_cart",
      ]);
      expect(tools.every((tool) => tool.inputSchema && tool.outputSchema)).toBe(true);

      const search = {
        city: "Mumbai",
        restaurants: [],
        filter_counts: {
          city: 20,
          is_open: 18,
          open_hours: 0,
          cuisine: 0,
          min_rating: 0,
          diet_compatible: 0,
          veg: 0,
          price: 0,
          eta: 0,
        },
        empty_reason: "All 18 restaurants marked open in Mumbai are outside their listed hours in IST right now.",
      };
      commerceMocks.searchRestaurants.mockResolvedValue(search);
      const searchResult = await client.callTool({
        name: "search_restaurants",
        arguments: { city: "Mumbai", veg: true },
      });
      expect(commerceMocks.searchRestaurants).toHaveBeenCalledWith(user, {
        city: "Mumbai",
        veg: true,
      });
      expect(searchResult.structuredContent).toEqual({ ok: true, data: search });

      commerceMocks.getCart.mockResolvedValue({
        cart_id: "cart-1",
        items: [],
        total: 0,
        budget_warning: null,
      });
      const cartResult = await client.callTool({ name: "view_cart", arguments: {} });
      expect(cartResult.structuredContent).toEqual({
        ok: true,
        data: { cart_id: "cart-1", items: [], total: 0, budget_warning: null },
      });

      const cartWithWarning = {
        cart_id: "cart-1",
        items: [],
        total: 700,
        budget_warning: "Cart total ₹700 is above your ₹500 profile budget.",
      };
      commerceMocks.addToCart.mockResolvedValue(cartWithWarning);
      const addResult = await client.callTool({
        name: "add_to_cart",
        arguments: { dishId: "D0001", quantity: 1, max_total: 900 },
      });
      expect(commerceMocks.addToCart).toHaveBeenCalledWith(user, {
        dishId: "D0001",
        quantity: 1,
        max_total: 900,
      });
      expect(addResult.structuredContent).toMatchObject({
        ok: true,
        data: { total: 700, budget_warning: cartWithWarning.budget_warning },
      });

      const preview = {
        confirmation_id: "00000000-0000-4000-8000-000000000002",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        total: 700,
        max_total: 800,
        eta_minutes: 30,
        restaurant: { id: "R001", name: "Test Restaurant" },
        address: "City centre",
        items: [],
      };
      commerceMocks.previewOrder.mockResolvedValue(preview);
      const previewResult = await client.callTool({
        name: "preview_order",
        arguments: { max_total: 800 },
      });
      expect(commerceMocks.previewOrder).toHaveBeenCalledWith(user, { max_total: 800 });
      expect(previewResult.structuredContent).toMatchObject({
        ok: true,
        data: { confirmation_id: preview.confirmation_id, total: 700, max_total: 800 },
      });

      commerceMocks.addToCart.mockClear();
      const invalidResult = await client.callTool({
        name: "add_to_cart",
        arguments: { dishId: "bad-id", quantity: 0 },
      });
      expect(invalidResult.isError).toBe(true);
      expect(commerceMocks.addToCart).not.toHaveBeenCalled();
    } finally {
      await client.close();
      await handler.close();
    }
  });
});
