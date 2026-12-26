import { commerceResponse } from "@/lib/commerce/http";
import { previewOrder } from "@/lib/commerce/service";

export async function POST() {
  return commerceResponse(previewOrder);
}
