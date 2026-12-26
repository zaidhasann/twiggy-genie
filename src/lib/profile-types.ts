import type { CITIES, DIETS } from "@/lib/validation";

export type City = (typeof CITIES)[number];
export type Diet = (typeof DIETS)[number];

export type Profile = {
  user_id: string;
  city: City;
  address: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  budget: number | null;
  updated_at: string;
};
