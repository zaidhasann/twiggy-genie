import { z } from "zod";

export const searchSchema = z.object({
  cuisine: z.string().trim().min(1).max(80).optional(),
  veg: z.boolean().optional(),
  maxPrice: z.number().int().min(0).optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxEtaMinutes: z.number().int().min(0).optional(),
});

export const addCartItemSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99).default(1),
});

export const updateCartItemSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99),
});

export const removeCartItemSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
});

export const placeOrderSchema = z.object({
  confirmation_id: z.string().uuid(),
  confirm_high_value: z.boolean().default(false),
});

export type SearchFilters = z.infer<typeof searchSchema>;
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
