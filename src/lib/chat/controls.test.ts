import { describe, expect, it } from "vitest";
import {
  canConfirmPreview,
  extractPriceLimit,
  isExplicitConfirmation,
  latestPriceLimit,
} from "./controls";

describe("chat controls", () => {
  it.each([
    ["Keep it under ₹500", 500],
    ["My budget is Rs. 1,250", 1250],
    ["₹2,000 max please", 2000],
  ])("extracts a stated maximum from %s", (text, expected) => {
    expect(extractPriceLimit(text)).toBe(expected);
  });

  it("uses the most recent explicit price limit in conversation history", () => {
    expect(
      latestPriceLimit([
        { role: "user", parts: [{ type: "text", text: "Under ₹500 please" }] },
        { role: "assistant", parts: [{ type: "text", text: "Sure." }] },
        { role: "user", parts: [{ type: "text", text: "Actually, under ₹800." }] },
      ]),
    ).toBe(800);
  });

  it.each(["Yes", "go ahead!", "haan kar do"])("recognizes explicit confirmation: %s", (text) => {
    expect(isExplicitConfirmation(text)).toBe(true);
  });

  it.each(["Yes, add one more", "Looks good", "yes but change the address"])(
    "does not treat an edit or ambiguous reply as confirmation: %s",
    (text) => {
      expect(isExplicitConfirmation(text)).toBe(false);
    },
  );

  it("only confirms an active preview within the user's price limit", () => {
    const preview = { expires_at: new Date(5000).toISOString(), total: 500 };

    expect(canConfirmPreview("yes", preview, 500, 1000)).toBe(true);
    expect(canConfirmPreview("yes", null, 500, 1000)).toBe(false);
    expect(canConfirmPreview("yes, add one more", preview, 500, 1000)).toBe(false);
    expect(canConfirmPreview("yes", preview, 499, 1000)).toBe(false);
    expect(canConfirmPreview("yes", { ...preview, expires_at: new Date(1000).toISOString() }, 500, 1000)).toBe(false);
  });
});
