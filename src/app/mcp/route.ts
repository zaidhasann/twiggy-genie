import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { createCommerceMcpHandler } from "@/lib/mcp/server";

async function handleMcp(request: Request): Promise<Response> {
  if (!/^Bearer\s+\S+$/i.test(request.headers.get("authorization") ?? "")) {
    return NextResponse.json({ error: "A bearer token is required." }, { status: 401 });
  }

  try {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Invalid or expired bearer token." }, { status: 401 });
    }
    if (!user.profile) {
      return NextResponse.json({ error: "Complete your profile before using commerce tools." }, { status: 409 });
    }
    const handler = createCommerceMcpHandler({ ...user, profile: user.profile });
    try {
      return await handler.fetch(request);
    } finally {
      await handler.close();
    }
  } catch (error) {
    console.error("MCP request failed", error);
    return NextResponse.json({ error: "MCP request failed." }, { status: 500 });
  }
}

export const POST = handleMcp;
export const GET = handleMcp;
export const DELETE = handleMcp;
