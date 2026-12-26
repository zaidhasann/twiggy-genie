import { describe, expect, it } from "vitest";
import { genieMcpToolSchemas } from "./tools";

describe("Genie MCP tool allowlist", () => {
  it("allows commerce and editing tools but never exposes order placement", () => {
    expect(Object.keys(genieMcpToolSchemas)).toEqual([
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "update_cart",
      "remove_from_cart",
      "view_cart",
      "preview_order",
      "track_order",
      "cancel_order",
    ]);
    expect(genieMcpToolSchemas).not.toHaveProperty("place_order");
  });
});
