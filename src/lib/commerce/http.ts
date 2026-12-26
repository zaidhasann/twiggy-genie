import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { CommerceError } from "./errors";
import type { AuthUser } from "@/lib/auth";

export async function commerceResponse<T>(
  action: (user: AuthUser & { profile: NonNullable<AuthUser["profile"]> }) => Promise<T>,
): Promise<NextResponse> {
  try {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!user.profile) {
      return NextResponse.json({ error: "Complete your profile before ordering." }, { status: 409 });
    }
    return NextResponse.json(await action({ ...user, profile: user.profile }));
  } catch (error) {
    if (error instanceof CommerceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    console.error("Commerce request failed", error);
    return NextResponse.json({ error: "Commerce request failed." }, { status: 500 });
  }
}
