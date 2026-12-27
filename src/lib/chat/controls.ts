import { CITIES } from "@/lib/validation";
import type { City } from "@/lib/profile-types";

export type ChatMessageText = {
  role: string;
  parts: ReadonlyArray<{ type: string; text?: string }>;
};

export function extractCity(text: string): City | null {
  return CITIES.find((city) => new RegExp(`\\b${city}\\b`, "i").test(text)) ?? null;
}

export function latestRequestedCity(messages: readonly ChatMessageText[]): City | null {
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user");
  return latestUserMessage?.parts
    .filter((part) => part.type === "text")
    .map((part) => extractCity(part.text ?? ""))
    .find((value): value is City => value !== null) ?? null;
}

export function extractPriceLimit(text: string): number | null {
  const patterns = [
    /(?:under|below|less than|up to|upto|within|at most|no more than|budget(?: of| is)?|spend(?: no more than)?|price limit(?: of)?|(?:preview\s+)?limit(?:\s+(?:is|of))?|limit(?:ed)? to)\s*(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d{1,7})\b/i,
    /(?:₹|rs\.?|inr)\s*(\d{1,3}(?:,\d{3})+|\d{1,7})\s*(?:max(?:imum)?|limit|or less|and under)\b/i,
    /(?:increase|raise|set|change)\s+(?:my\s+)?(?:budget|spending limit|price limit)\s+(?:to|at)\s*(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d{1,7})\b/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const amount = Number(match[1].replace(/,/g, ""));
      return Number.isSafeInteger(amount) ? amount : null;
    }
  }

  return null;
}

export function latestPriceLimit(messages: readonly ChatMessageText[]): number | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== "user") {
      continue;
    }

    const limit = extractPriceLimit(
      message.parts
        .filter((part) => part.type === "text")
        .map((part) => part.text ?? "")
        .join("\n"),
    );
    if (limit !== null) {
      return limit;
    }
  }

  return null;
}

export function isExplicitConfirmation(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[.!?]+$/g, "").trim();
  return /^(?:yes|yeah|yep|sure|confirm|confirm it|confirm order|place it|place order|go ahead|do it|haan|han|ha|kar do|haan kar do|order kar do)$/.test(
    normalized,
  );
}

export function canConfirmPreview(
  text: string,
  preview: { expires_at: string; total: number } | null,
  priceLimit: number | null,
  now = Date.now(),
): boolean {
  if (!preview || !isExplicitConfirmation(text)) {
    return false;
  }

  const expiresAt = Date.parse(preview.expires_at);
  return Number.isFinite(expiresAt) &&
    expiresAt > now &&
    (priceLimit === null || preview.total <= priceLimit);
}
