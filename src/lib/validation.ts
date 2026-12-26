import { z } from "zod";

export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;

const allergensSchema = z
  .array(z.string().trim().min(1).max(64))
  .max(20)
  .default([]);

export const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export const loginSchema = signupSchema;

export const evalTokenSchema = z.object({
  diet: z.enum(DIETS),
  allergens: allergensSchema,
  city: z.enum(CITIES),
  budget: z.number().int().min(0).nullable().optional(),
});

export const profileUpdateSchema = z.object({
  city: z.enum(CITIES),
  address: z.string().trim().max(300).default(""),
  diet: z.enum(DIETS),
  allergens: allergensSchema,
  budget: z.number().int().min(0).nullable().optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
});

export type EvalTokenInput = z.infer<typeof evalTokenSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
