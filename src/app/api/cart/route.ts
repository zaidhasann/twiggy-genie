import { NextResponse } from "next/server";
import { commerceResponse } from "@/lib/commerce/http";
import { addToCart, getCart, removeFromCart, updateCartItem } from "@/lib/commerce/service";
import { addCartItemSchema, removeCartItemSchema, updateCartItemSchema } from "@/lib/commerce/schemas";

export async function GET() {
  return commerceResponse(getCart);
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = addCartItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart item." }, { status: 400 });
  }
  return commerceResponse((user) => addToCart(user, parsed.data));
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = updateCartItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart update." }, { status: 400 });
  }
  return commerceResponse((user) => updateCartItem(user, parsed.data));
}

export async function DELETE(request: Request) {
  const parsed = removeCartItemSchema.safeParse({
    dishId: new URL(request.url).searchParams.get("dishId"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "A valid dishId is required." }, { status: 400 });
  }
  return commerceResponse((user) => removeFromCart(user, parsed.data.dishId));
}
