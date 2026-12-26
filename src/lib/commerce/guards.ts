import type { Profile } from "@/lib/profile-types";
import type { Dish, Restaurant } from "./types";

export function isDishAllowed(dish: Dish, profile: Profile): boolean {
  const dietAllowed =
    profile.diet === "nonveg" ||
    (profile.diet === "eggetarian" && dish.veg_type !== "nonveg") ||
    (profile.diet === "veg" && dish.veg_type === "veg") ||
    (profile.diet === "jain" && dish.veg_type === "veg" && dish.jain_friendly);

  if (!dietAllowed) {
    return false;
  }

  const blockedAllergens = new Set(profile.allergens.map((allergen) => allergen.toLowerCase()));
  return !dish.allergens.some((allergen) => blockedAllergens.has(allergen.toLowerCase()));
}

function localMinutesInIndia(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return hour * 60 + minute;
}

function parseOpenHours(openHours: string): [number, number] | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(openHours);
  if (!match) {
    return null;
  }
  return [Number(match[1]) * 60 + Number(match[2]), Number(match[3]) * 60 + Number(match[4])];
}

export function isRestaurantOpen(restaurant: Restaurant, now = new Date()): boolean {
  if (!restaurant.is_open) {
    return false;
  }

  const hours = parseOpenHours(restaurant.open_hours);
  if (!hours) {
    return false;
  }
  const [opensAt, closesAt] = hours;
  if (opensAt === closesAt) {
    return true;
  }

  const currentMinute = localMinutesInIndia(now);
  return opensAt < closesAt
    ? currentMinute >= opensAt && currentMinute < closesAt
    : currentMinute >= opensAt || currentMinute < closesAt;
}

export function travelMinutes(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(toLat - fromLat);
  const longitudeDelta = radians(toLng - fromLng);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLat)) *
      Math.cos(radians(toLat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.ceil((distanceKm / 20) * 60);
}

export function etaMinutes(
  prepMinutes: number,
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): number {
  return prepMinutes + travelMinutes(fromLat, fromLng, toLat, toLng);
}
