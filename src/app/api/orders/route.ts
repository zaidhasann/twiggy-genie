import { NextResponse } from "next/server";
import { commerceResponse } from "@/lib/commerce/http";
import { placeOrder } from "@/lib/commerce/service";
import { placeOrderSchema } from "@/lib/commerce/schemas";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order confirmation." }, { status: 400 });
  }
  return commerceResponse((user) =>
    placeOrder(user, parsed.data.confirmation_id, parsed.data.confirm_high_value),
  );
}
