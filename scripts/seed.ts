import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";
import dishes from "../data/dishes.json";
import restaurants from "../data/restaurants.json";

loadEnvConfig(process.cwd());

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set before seeding.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function seedRestaurants(): Promise<void> {
  for (let offset = 0; offset < restaurants.length; offset += 500) {
    const { error } = await supabase
      .from("restaurants")
      .upsert(restaurants.slice(offset, offset + 500), { onConflict: "id" });
    if (error) {
      throw new Error(`Failed to seed restaurants at row ${offset}: ${error.message}`);
    }
  }
}

async function seedDishes(): Promise<void> {
  for (let offset = 0; offset < dishes.length; offset += 500) {
    const { error } = await supabase
      .from("dishes")
      .upsert(dishes.slice(offset, offset + 500), { onConflict: "id" });
    if (error) {
      throw new Error(`Failed to seed dishes at row ${offset}: ${error.message}`);
    }
  }
}

async function main(): Promise<void> {
  await seedRestaurants();
  await seedDishes();
  console.log(`Seeded ${restaurants.length} restaurants and ${dishes.length} dishes.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
