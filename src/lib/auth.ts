import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { connection, type NextResponse } from "next/server";
import {
  extractSessionToken,
  hashPassword,
  hashSessionToken,
  newOpaqueSessionToken,
  verifyPassword,
} from "@/lib/auth-primitives";
import { getProfile } from "@/lib/profile";
import { getCityCenter } from "@/lib/profile-location";
import type { Profile } from "@/lib/profile-types";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { EvalTokenInput } from "@/lib/validation";

const SESSION_COOKIE = "twiggy_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;

export type AuthUser = {
  id: string;
  email: string;
  is_eval: boolean;
  profile: Profile | null;
};

async function createSession(userId: string): Promise<string> {
  const token = newOpaqueSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000).toISOString();
  const { error } = await getSupabaseAdmin().from("sessions").insert({
    user_id: userId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error(`Could not create session: ${error.message}`);
  }

  return token;
}

async function insertUser(
  email: string,
  password: string,
  isEval: boolean,
): Promise<{ id: string; email: string; is_eval: boolean }> {
  const passwordHash = await hashPassword(password);
  const { data, error } = await getSupabaseAdmin()
    .from("users")
    .insert({ email, password_hash: passwordHash, is_eval: isEval })
    .select("id, email, is_eval")
    .single();

  if (error?.code === "23505") {
    throw new Error("An account with this email already exists.");
  }
  if (error || !data) {
    throw new Error(`Could not create user: ${error?.message ?? "No user was returned."}`);
  }

  return data;
}

async function createUserAndSession(
  email: string,
  password: string,
  isEval: boolean,
  profile?: EvalTokenInput,
): Promise<{ user: AuthUser; token: string }> {
  const user = await insertUser(email, password, isEval);

  try {
    if (profile) {
      const center = getCityCenter(profile.city);
      const { error } = await getSupabaseAdmin().from("profiles").insert({
        user_id: user.id,
        city: profile.city,
        address: `${profile.city} city centre`,
        lat: center.lat,
        lng: center.lng,
        diet: profile.diet,
        allergens: profile.allergens,
        budget: profile.budget ?? null,
      });

      if (error) {
        throw new Error(`Could not create profile: ${error.message}`);
      }
    }

    const token = await createSession(user.id);
    return { user: { ...user, profile: null }, token };
  } catch (error) {
    const { error: cleanupError } = await getSupabaseAdmin()
      .from("users")
      .delete()
      .eq("id", user.id);
    if (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "User setup failed, and cleanup of the incomplete account also failed.",
      );
    }
    throw error;
  }
}

export async function signup(
  email: string,
  password: string,
): Promise<{ user: AuthUser; token: string }> {
  return createUserAndSession(email.toLowerCase(), password, false);
}

export async function createEvalUser(
  profile: EvalTokenInput,
): Promise<{ user: AuthUser; token: string }> {
  const email = `eval-${randomUUID()}@twiggy.local`;
  const password = randomBytes(32).toString("base64url");
  const created = await createUserAndSession(email, password, true, profile);
  const center = getCityCenter(profile.city);
  return {
    ...created,
    user: {
      ...created.user,
      profile: {
        user_id: created.user.id,
        city: profile.city,
        address: `${profile.city} city centre`,
        lat: center.lat,
        lng: center.lng,
        diet: profile.diet,
        allergens: profile.allergens,
        budget: profile.budget ?? null,
        updated_at: new Date().toISOString(),
      },
    },
  };
}

export async function login(
  email: string,
  password: string,
): Promise<{ user: AuthUser; token: string } | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("users")
    .select("id, email, password_hash, is_eval")
    .eq("email", email.toLowerCase())
    .maybeSingle();

  if (error) {
    throw new Error(`Could not look up account: ${error.message}`);
  }
  if (!data || !(await verifyPassword(password, data.password_hash))) {
    return null;
  }

  const profile = await getProfile(data.id);
  const token = await createSession(data.id);
  return {
    user: { id: data.id, email: data.email, is_eval: data.is_eval, profile },
    token,
  };
}

export async function getUser(): Promise<AuthUser | null> {
  const token = await getSessionToken();

  if (!token) {
    return null;
  }

  await connection();
  const now = new Date().toISOString();
  const { data: session, error: sessionError } = await getSupabaseAdmin()
    .from("sessions")
    .select("user_id")
    .eq("token_hash", hashSessionToken(token))
    .gt("expires_at", now)
    .maybeSingle();

  if (sessionError) {
    throw new Error(`Could not validate session: ${sessionError.message}`);
  }
  if (!session) {
    return null;
  }

  const { data: user, error: userError } = await getSupabaseAdmin()
    .from("users")
    .select("id, email, is_eval")
    .eq("id", session.user_id)
    .maybeSingle();

  if (userError) {
    throw new Error(`Could not load session user: ${userError.message}`);
  }
  if (!user) {
    return null;
  }

  return { ...user, profile: await getProfile(user.id) };
}

export async function getSessionToken(): Promise<string | null> {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");
  const cookieToken = (await cookies()).get(SESSION_COOKIE)?.value;
  return extractSessionToken(authorization, cookieToken) ?? null;
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_LIFETIME_SECONDS,
  });
}
