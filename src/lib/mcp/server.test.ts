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

      commerceMocks.getCart.mockResolvedValue({ cart_id: "cart-1", items: [], total: 0 });
      const cartResult = await client.callTool({ name: "view_cart", arguments: {} });
      expect(cartResult.structuredContent).toEqual({
        ok: true,
        data: { cart_id: "cart-1", items: [], total: 0 },
      });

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
