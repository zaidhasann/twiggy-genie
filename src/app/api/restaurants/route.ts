import { NextResponse } from "next/server";
import { commerceResponse } from "@/lib/commerce/http";
import { searchRestaurants } from "@/lib/commerce/service";
import { searchSchema } from "@/lib/commerce/schemas";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const rawFilters: Record<string, unknown> = {
    city: params.get("city") ?? undefined,
    cuisine: params.get("cuisine") ?? undefined,
    veg: params.has("veg") ? params.get("veg") : undefined,
    maxPrice: params.has("maxPrice") ? Number(params.get("maxPrice")) : undefined,
    minRating: params.has("minRating") ? Number(params.get("minRating")) : undefined,
    maxEtaMinutes: params.has("maxEtaMinutes") ? Number(params.get("maxEtaMinutes")) : undefined,
  };
  if (typeof rawFilters.veg === "string") {
    rawFilters.veg =
      rawFilters.veg === "true" ? true : rawFilters.veg === "false" ? false : rawFilters.veg;
  }
  const parsed = searchSchema.safeParse(rawFilters);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid restaurant search filters." }, { status: 400 });
  }
  return commerceResponse((user) => searchRestaurants(user, parsed.data));
}
