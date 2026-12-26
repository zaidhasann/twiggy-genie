import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { getCityCenter } from "@/lib/profile-location";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { profileUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ profile: user.profile });
  } catch (error) {
    console.error("Profile read failed", error);
    return NextResponse.json({ error: "Could not load profile." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile details." }, { status: 400 });
  }

  try {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const cityCenter = getCityCenter(parsed.data.city);
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .upsert(
        {
          user_id: user.id,
          city: parsed.data.city,
          address: parsed.data.address,
          lat: parsed.data.lat ?? cityCenter.lat,
          lng: parsed.data.lng ?? cityCenter.lng,
          diet: parsed.data.diet,
          allergens: parsed.data.allergens,
          budget: parsed.data.budget ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Profile update failed: ${error?.message ?? "No profile was returned."}`);
    }
    return NextResponse.json({ profile: data });
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication required.") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("Profile update failed", error);
    return NextResponse.json({ error: "Could not save profile." }, { status: 500 });
  }
}
