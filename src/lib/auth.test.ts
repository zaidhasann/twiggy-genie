import { describe, expect, it } from "vitest";
import { extractSessionToken, hashPassword, hashSessionToken, verifyPassword } from "./auth-primitives";
import { getCityCenter } from "./profile-location";
import { evalTokenSchema } from "./validation";

describe("authentication primitives", () => {
  it("hashes passwords and verifies only the matching password", async () => {
    const passwordHash = await hashPassword("test-password-123");

    expect(passwordHash).not.toBe("test-password-123");
    await expect(verifyPassword("test-password-123", passwordHash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", passwordHash)).resolves.toBe(false);
  }, 20_000);

  it("stores a one-way digest of session tokens", () => {
    const token = "opaque-session-token";
    const digest = hashSessionToken(token);

    expect(digest).not.toBe(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uses a bearer token in preference to a cookie and rejects malformed authorization", () => {
    expect(extractSessionToken("Bearer from-header", "from-cookie")).toBe("from-header");
    expect(extractSessionToken("Basic invalid", "from-cookie")).toBeUndefined();
    expect(extractSessionToken(null, "from-cookie")).toBe("from-cookie");
  });
});

describe("evaluation profile defaults", () => {
  it("uses the configured centre for the requested city", () => {
    expect(getCityCenter("Mumbai")).toEqual({ lat: 19.076, lng: 72.8777 });
  });

  it("validates evaluation profiles and defaults omitted allergens", () => {
    expect(evalTokenSchema.parse({ diet: "jain", city: "Pune" }).allergens).toEqual([]);
    expect(evalTokenSchema.safeParse({ diet: "jain", city: "London" }).success).toBe(false);
    expect(evalTokenSchema.safeParse({ diet: "vegan", city: "Pune" }).success).toBe(false);
  });
});
