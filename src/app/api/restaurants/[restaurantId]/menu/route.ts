import { commerceResponse } from "@/lib/commerce/http";
import { getMenu } from "@/lib/commerce/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ restaurantId: string }> },
) {
  const { restaurantId } = await params;
  if (!/^R\d{3}$/.test(restaurantId)) {
    return Response.json({ error: "Invalid restaurant ID." }, { status: 400 });
  }
  return commerceResponse((user) => getMenu(user, restaurantId));
}
