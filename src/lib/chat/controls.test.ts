import { describe, expect, it } from "vitest";
import {
  canConfirmPreview,
  extractCity,
  extractPriceLimit,
  isExplicitConfirmation,
  latestRequestedCity,
  latestPriceLimit,
} from "./controls";

describe("chat controls", () => {
  it("extracts a specifically requested city and keeps the latest city in context", () => {
    expect(extractCity("Find options in Mumbai")).toBe("Mumbai");
    expect(
      latestRequestedCity([
        { role: "user", parts: [{ type: "text", text: "Show me Bengaluru options." }] },
        { role: "assistant", parts: [{ type: "text", text: "Okay." }] },
        { role: "user", parts: [{ type: "text", text: "Actually search in Pune." }] },
      ]),
    ).toBe("Pune");
    expect(
      latestRequestedCity([
        { role: "user", parts: [{ type: "text", text: "Show me Bengaluru options." }] },
        { role: "assistant", parts: [{ type: "text", text: "Okay." }] },
        { role: "user", parts: [{ type: "text", text: "Now use my profile city." }] },
      ]),
    ).toBeNull();
    expect(latestRequestedCity([{ role: "user", parts: [{ type: "text", text: "Find dinner." }] }])).toBeNull();
  });

  it.each([
    ["Keep it under ₹500", 500],
    ["My budget is Rs. 1,250", 1250],
    ["₹2,000 max please", 2000],
    ["Raise my budget to ₹900", 900],
    ["My preview limit is ₹0", 0],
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
