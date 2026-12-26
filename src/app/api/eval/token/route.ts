import { NextResponse } from "next/server";
import { createEvalUser } from "@/lib/auth";
import { evalTokenSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = evalTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid evaluation profile." }, { status: 400 });
  }

  try {
    const { token } = await createEvalUser(parsed.data);
    return NextResponse.json({ token }, { status: 201 });
  } catch (error) {
    console.error("Evaluation token creation failed", error);
    return NextResponse.json({ error: "Could not create an evaluation user." }, { status: 500 });
  }
}
