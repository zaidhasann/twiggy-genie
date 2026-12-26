import { NextResponse } from "next/server";
import { commerceResponse } from "@/lib/commerce/http";
import { trackOrder } from "@/lib/commerce/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(orderId)) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }
  return commerceResponse((user) => trackOrder(user, orderId));
}
