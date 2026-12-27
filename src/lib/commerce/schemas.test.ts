import { describe, expect, it } from "vitest";
import { previewOrderSchema, searchSchema } from "./schemas";

describe("restaurant search input schema", () => {
  it("accepts a supported city override", () => {
    expect(searchSchema.parse({ city: "Mumbai", veg: true })).toEqual({
      city: "Mumbai",
      veg: true,
    });
    expect(searchSchema.safeParse({ city: "Kolkata" }).success).toBe(false);
  });
});

describe("preview input schema", () => {
  it("allows an omitted max_total so service can use the profile default", () => {
    expect(previewOrderSchema.parse({})).toEqual({});
  });

  it("accepts explicit non-negative integer preview limits only", () => {
    expect(previewOrderSchema.parse({ max_total: 900 })).toEqual({ max_total: 900 });
    expect(previewOrderSchema.safeParse({ max_total: -1 }).success).toBe(false);
    expect(previewOrderSchema.safeParse({ max_total: 900.5 }).success).toBe(false);
  });
});
