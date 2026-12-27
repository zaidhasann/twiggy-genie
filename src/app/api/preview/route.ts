import { NextResponse } from "next/server";
import { commerceResponse } from "@/lib/commerce/http";
import { previewOrderSchema } from "@/lib/commerce/schemas";
import { previewOrder } from "@/lib/commerce/service";

export async function POST(request: Request) {
  const rawBody = await request.text();
  let body: unknown = {};
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody) as unknown;
    } catch {
      return NextResponse.json({ error: "Invalid preview request." }, { status: 400 });
    }
  }
  const parsed = previewOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid preview request." }, { status: 400 });
  }
  return commerceResponse((user) => previewOrder(user, parsed.data));
}
