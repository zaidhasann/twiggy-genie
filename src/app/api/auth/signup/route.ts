import { NextResponse } from "next/server";
import { signup, setSessionCookie } from "@/lib/auth";
import { signupSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and a password of at least 8 characters." }, { status: 400 });
  }

  try {
    const { user, token } = await signup(parsed.data.email, parsed.data.password);
    const response = NextResponse.json({ user: { id: user.id, email: user.email } }, { status: 201 });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === "An account with this email already exists.") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Signup failed", error);
    return NextResponse.json({ error: "Account creation failed. Please try again." }, { status: 500 });
  }
}
