import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Profile } from "@/lib/profile-types";

export type { City, Diet, Profile } from "@/lib/profile-types";

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load profile: ${error.message}`);
  }

  return data as Profile | null;
}
