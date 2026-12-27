import { z } from "zod";
import {
  addCartItemSchema,
  previewOrderSchema,
  removeCartItemSchema,
  searchSchema,
  updateCartItemSchema,
} from "@/lib/commerce/schemas";

const restaurantIdSchema = z.object({
  restaurantId: z.string().regex(/^R\d{3}$/),
});
const orderIdSchema = z.object({
  orderId: z.string().uuid(),
});
const emptySchema = z.object({});

export const genieMcpToolSchemas = {
  search_restaurants: { inputSchema: searchSchema },
  get_menu: { inputSchema: restaurantIdSchema },
  add_to_cart: { inputSchema: addCartItemSchema },
  update_cart: { inputSchema: updateCartItemSchema },
  remove_from_cart: { inputSchema: removeCartItemSchema },
  view_cart: { inputSchema: emptySchema },
  preview_order: { inputSchema: previewOrderSchema },
  track_order: { inputSchema: orderIdSchema },
  cancel_order: { inputSchema: orderIdSchema },
};
