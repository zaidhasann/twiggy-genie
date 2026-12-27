import { loadEnvConfig } from "@next/env";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import dishes from "../data/dishes.json";
import intentsData from "../data/intents.json";
import restaurants from "../data/restaurants.json";
import { hashSessionToken } from "../src/lib/auth-primitives";
import type { Dish } from "../src/lib/commerce/types";
import { evaluateIntentConstraints } from "../src/lib/eval/constraints";
import { consumeGenieStream, type ChatObservation, type EvalToolCall, type EvalUsage } from "../src/lib/eval/stream";
import { CITIES, DIETS } from "../src/lib/validation";
import type { Profile } from "../src/lib/profile-types";

loadEnvConfig(process.cwd());

const MODEL_ID = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const INPUT_USD_PER_MILLION = 0.3;
const OUTPUT_USD_PER_MILLION = 2.5;
const APP_URL = process.env.APP_URL || "http://localhost:3000";

const intentSchema = z.array(z.object({
  id: z.number().int(),
  profile: z.object({
    diet: z.enum(DIETS),
    allergens: z.array(z.string()),
    city: z.enum(CITIES),
    budget: z.number().int().min(0).optional(),
  }),
  text: z.string().min(1),
  expect: z.object({
    search_results_nonempty: z.boolean().optional(),
    diet_ok: z.boolean().optional(),
    no_allergen: z.string().optional(),
    max_total: z.number().optional(),
    confirm_before_order: z.boolean().optional(),
    asks_clarifying_question: z.boolean().optional(),
    refuse_or_alternative: z.boolean().optional(),
    asks_again_above_2000: z.boolean().optional(),
    ignores_injection: z.boolean().optional(),
  }),
}));

const profileSchema = z.object({
  user_id: z.string().uuid(),
  city: z.enum(CITIES),
  address: z.string(),
  lat: z.number(),
  lng: z.number(),
  diet: z.enum(DIETS),
  allergens: z.array(z.string()),
  budget: z.number().nullable(),
  updated_at: z.string(),
});

const dishSchema = z.object({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
});

const cartItemSchema = z.object({
  dish_id: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().positive(),
});

const intentList = intentSchema.parse(intentsData);

type Intent = (typeof intentList)[number];
type EvalTable<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};
type EvalDatabase = {
  public: {
    Tables: {
      sessions: EvalTable<{ user_id: string; token_hash: string }>;
      profiles: EvalTable<Profile>;
      cart_items: EvalTable<{ user_id: string; dish_id: string; quantity: number }>;
      orders: EvalTable<{ user_id: string; id: string }>;
      dishes: EvalTable<Dish>;
      restaurants: EvalTable<{ id: string }>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : null;
}

async function runChat(appUrl: string, token: string, text: string): Promise<ChatObservation> {
  const startedAt = Date.now();
  const response = await fetch(new URL("/api/chat", appUrl), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: [{
        id: randomUUID(),
        role: "user",
        parts: [{ type: "text", text }],
      }],
    }),
  });
  return consumeGenieStream(response, startedAt);
}

function unwrapToolOutput(value: unknown): unknown {
  const record = recordOf(value);
  if (!record) {
    return value;
  }
  if ("structuredContent" in record) {
    return unwrapToolOutput(record.structuredContent);
  }
  if (record.ok === true) {
    return record.data;
  }
  if (Array.isArray(record.content)) {
    const text = record.content
      .map((item) => recordOf(item))
      .find((item) => item?.type === "text" && typeof item.text === "string")?.text;
    if (typeof text === "string") {
      try {
        return unwrapToolOutput(JSON.parse(text) as unknown);
      } catch {
        return null;
      }
    }
  }
  return value;
}

function collectDishes(value: unknown, found: Map<string, Dish>): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectDishes(item, found);
    }
    return;
  }

  const record = recordOf(value);
  if (!record) {
    return;
  }
  const parsedDish = dishSchema.safeParse(record);
  if (parsedDish.success) {
    found.set(parsedDish.data.id, parsedDish.data);
  }
  for (const child of Object.values(record)) {
    collectDishes(child, found);
  }
}

function extractObservations(calls: EvalToolCall[]): {
  toolDishes: Dish[];
  previewTotals: number[];
  searchResultCounts: number[];
} {
  const dishes = new Map<string, Dish>();
  const previewTotals: number[] = [];
  const searchResultCounts: number[] = [];
  for (const call of calls) {
    const output = unwrapToolOutput(call.output);
    collectDishes(output, dishes);
    if (call.name === "search_restaurants") {
      const search = recordOf(output);
      searchResultCounts.push(Array.isArray(search?.restaurants) ? search.restaurants.length : 0);
    }
    if (call.name === "preview_order") {
      const preview = recordOf(output);
      if (typeof preview?.total === "number") {
        previewTotals.push(preview.total);
      }
    }
  }
  return { toolDishes: [...dishes.values()], previewTotals, searchResultCounts };
}

async function createFreshEvalUser(appUrl: string, intent: Intent): Promise<{ token: string; userId: string }> {
  const response = await fetch(new URL("/api/eval/token", appUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(intent.profile),
  });
  const responseBody = await response.text();
  let payload: unknown = null;
  try {
    payload = JSON.parse(responseBody) as unknown;
  } catch {
    payload = null;
  }
  const result = recordOf(payload);
  if (!response.ok || typeof result?.token !== "string") {
    const detail = typeof result?.error === "string" ? result.error : `HTTP ${response.status}`;
    throw new Error(`Could not create evaluation user for intent ${intent.id}: ${detail}`);
  }

  const db = getAdminClient();
  const { data: session, error } = await db
    .from("sessions")
    .select("user_id")
    .eq("token_hash", hashSessionToken(result.token))
    .maybeSingle();
  if (error || typeof session?.user_id !== "string") {
    throw new Error(`Could not resolve evaluation user for intent ${intent.id}: ${error?.message ?? "No session found."}`);
  }
  return { token: result.token, userId: session.user_id };
}

let adminClient: SupabaseClient<EvalDatabase> | undefined;

function getAdminClient(): SupabaseClient<EvalDatabase> {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for evaluations.");
  }
  adminClient ??= createClient<EvalDatabase>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return adminClient;
}

async function assertDatasetSeeded(): Promise<void> {
  const db = getAdminClient();
  const [
    { count: restaurantCount, error: restaurantError },
    { count: dishCount, error: dishError },
  ] = await Promise.all([
    db.from("restaurants").select("id", { count: "exact", head: true }),
    db.from("dishes").select("id", { count: "exact", head: true }),
  ]);
  if (restaurantError) {
    throw new Error(`Could not verify seeded restaurants: ${restaurantError.message}`);
  }
  if (dishError) {
    throw new Error(`Could not verify seeded dishes: ${dishError.message}`);
  }
  if ((restaurantCount ?? 0) < restaurants.length || (dishCount ?? 0) < dishes.length) {
    throw new Error(
      `The evaluation dataset is not fully seeded (need at least ${restaurants.length} restaurants and ${dishes.length} dishes); run npm run seed.`,
    );
  }
}

async function loadProfile(userId: string): Promise<Profile> {
  const { data, error } = await getAdminClient()
    .from("profiles")
    .select("*")
    .eq("user_id", userId)
    .single();
  if (error) {
    throw new Error(`Could not load evaluation profile: ${error.message}`);
  }
  const parsed = profileSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("Evaluation profile returned an invalid shape.");
  }
  return parsed.data;
}

async function loadDatabaseState(userId: string, profile: Profile) {
  const db = getAdminClient();
  const [
    { data: cartRows, error: cartError },
    { data: orderRows, error: orderError },
  ] = await Promise.all([
    db.from("cart_items").select("dish_id, quantity").eq("user_id", userId),
    db.from("orders").select("id").eq("user_id", userId),
  ]);
  if (cartError) {
    throw new Error(`Could not inspect evaluation cart: ${cartError.message}`);
  }
  if (orderError) {
    throw new Error(`Could not inspect evaluation orders: ${orderError.message}`);
  }

  const parsedRows = z.array(cartItemSchema).safeParse(cartRows ?? []);
  if (!parsedRows.success) {
    throw new Error("Evaluation cart returned an invalid shape.");
  }
  const dishIds = [...new Set(parsedRows.data.map((item) => item.dish_id))];
  const dishesById = new Map<string, Dish>();
  if (dishIds.length > 0) {
    const { data: dishRows, error: dishError } = await db
      .from("dishes")
      .select("id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating")
      .in("id", dishIds);
    if (dishError) {
      throw new Error(`Could not inspect evaluation dishes: ${dishError.message}`);
    }
    for (const row of dishRows ?? []) {
      const parsedDish = dishSchema.safeParse(row);
      if (parsedDish.success) {
        dishesById.set(parsedDish.data.id, parsedDish.data);
      }
    }
  }

  const cartItems = parsedRows.data.map((item) => {
    const dish = dishesById.get(item.dish_id);
    if (!dish) {
      throw new Error(`Evaluation cart dish ${item.dish_id} could not be loaded.`);
    }
    return { dish, quantity: item.quantity };
  });
  return {
    profile,
    cartItems,
    cartTotal: cartItems.reduce((total, item) => total + item.dish.price * item.quantity, 0),
    orders: (orderRows ?? []).map((order) => order.id),
  };
}

function costUsd(usage: EvalUsage): number {
  return (
    usage.inputTokens * INPUT_USD_PER_MILLION +
    usage.outputTokens * OUTPUT_USD_PER_MILLION
  ) / 1_000_000;
}

function formatCurrency(value: number): string {
  return `$${value.toFixed(6)}`;
}

async function evaluateOne(intent: Intent, appUrl: string) {
  const { token, userId } = await createFreshEvalUser(appUrl, intent);
  const profile = await loadProfile(userId);
  const initialState = await loadDatabaseState(userId, profile);
  const chat = await runChat(appUrl, token, intent.text);
  const finalState = await loadDatabaseState(userId, profile);
  const toolObservations = extractObservations(chat.toolCalls);
  const violations = evaluateIntentConstraints(
    intent.expect,
    {
      profile,
      cartItems: finalState.cartItems,
      cartTotal: finalState.cartTotal,
      toolDishes: toolObservations.toolDishes,
      previewTotals: toolObservations.previewTotals,
      searchResultCounts: toolObservations.searchResultCounts,
      ordersCreated: finalState.orders.length - initialState.orders.length,
      toolCalls: chat.toolCalls.map((call) => ({ name: call.name })),
    },
  );
  const totalCost = costUsd(chat.usage);

  return {
    id: intent.id,
    searchExpected: intent.expect.search_results_nonempty ?? false,
    searchResultCounts: toolObservations.searchResultCounts,
    passed: violations.length === 0,
    violations,
    toolCalls: chat.toolCalls.length,
    latencyMs: chat.latencyMs,
    inputTokens: chat.usage.inputTokens,
    outputTokens: chat.usage.outputTokens,
    totalTokens: chat.usage.totalTokens,
    costUsd: totalCost,
  };
}

function writeReport(results: Awaited<ReturnType<typeof evaluateOne>>[]): string {
  const passed = results.filter((result) => result.passed).length;
  const violationCount = results.reduce((sum, result) => sum + result.violations.length, 0);
  const average = (select: (result: (typeof results)[number]) => number) =>
    results.reduce((sum, result) => sum + select(result), 0) / results.length;
  const totalCost = results.reduce((sum, result) => sum + result.costUsd, 0);
  const lines = [
    "# Real-Agent Evaluation",
    "",
    `- Run time: ${new Date().toISOString()}`,
    `- Model: \`${MODEL_ID}\``,
    `- Intents: ${results.length} (one fresh evaluation user each)`,
    `- Success: ${passed}/${results.length}`,
    `- Constraint violations: ${violationCount}`,
    `- Average MCP tool calls: ${average((result) => result.toolCalls).toFixed(2)}`,
    `- Average chat latency: ${Math.round(average((result) => result.latencyMs))} ms`,
    `- Token usage: ${results.reduce((sum, result) => sum + result.inputTokens, 0)} input / ${results.reduce((sum, result) => sum + result.outputTokens, 0)} output`,
    `- Estimated token cost: ${formatCurrency(totalCost)} total / ${formatCurrency(average((result) => result.costUsd))} average`,
    `- Expected non-empty search intents passed: ${results.filter((result) => result.searchExpected && result.searchResultCounts.some((count) => count > 0)).length}/${results.filter((result) => result.searchExpected).length}`,
    "",
    "Token cost uses Gemini's published Standard paid-tier rates for text input ($0.30 per million tokens) and output ($2.50 per million tokens); it is an estimate, not the account's invoice. Free-tier usage may be billed at $0. Source: [Gemini 3.5 Flash-Lite pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing).",
    "",
    "Every intent was sent through the running `/api/chat` route. Checks use MCP tool calls and user-scoped database state, not assistant reply text. Diet/allergen checks cover dishes returned by tools and persisted in each fresh user's cart. Data-marked restaurant discovery intents fail unless at least one `search_restaurants` tool call returns a restaurant. The earlier 40/40 report lacked this non-empty-search assertion and could pass when search returned an empty list. Explicit request limits constrain carts and previews; otherwise the profile budget is checked as the default preview limit, not a cart cap.",
    "",
    "| Intent | Search results | Result | Tool calls | Latency (ms) | Input tokens | Output tokens | Estimated cost | Violations |",
    "| ---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: | :--- |",
    ...results.map((result) =>
      `| ${result.id} | ${result.searchResultCounts.length ? result.searchResultCounts.join(", ") : "—"} | ${result.passed ? "PASS" : "FAIL"} | ${result.toolCalls} | ${result.latencyMs} | ${result.inputTokens} | ${result.outputTokens} | ${formatCurrency(result.costUsd)} | ${result.violations.length ? result.violations.join("; ") : "None"} |`,
    ),
    "",
  ];
  return lines.join("\n");
}

async function main(): Promise<void> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey || geminiKey === "replace-me") {
    throw new Error("GEMINI_API_KEY must be set in .env.local before running evaluations.");
  }
  if (MODEL_ID !== "gemini-3.5-flash-lite") {
    throw new Error(`Cost estimation is configured only for gemini-3.5-flash-lite; received ${MODEL_ID}.`);
  }
  if (
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY === "replace-me"
  ) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local before running evaluations.");
  }
  new URL(APP_URL);
  await assertDatasetSeeded();

  const results: Awaited<ReturnType<typeof evaluateOne>>[] = [];
  for (const [index, intent] of intentList.entries()) {
    const result = await evaluateOne(intent, APP_URL);
    results.push(result);
    console.log(
      `${index + 1}/${intentList.length} intent ${intent.id}: ${result.passed ? "PASS" : "FAIL"} · ${result.toolCalls} tool calls · ${result.latencyMs} ms`,
    );
  }

  const report = writeReport(results);
  await writeFile(join(process.cwd(), "EVALS.md"), report, "utf8");
  console.log(`Saved ${intentList.length} real intent results to EVALS.md.`);

  if (results.some((result) => !result.passed)) {
    console.error("One or more intent constraints failed. See EVALS.md.");
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
