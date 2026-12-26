import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function extractSessionToken(
  authorization: string | null,
  cookieToken: string | undefined,
): string | undefined {
  if (authorization !== null) {
    return /^Bearer\s+([^\s]+)$/i.exec(authorization)?.[1];
  }
  return cookieToken;
}

export function newOpaqueSessionToken(): string {
  return randomBytes(32).toString("base64url");
}
