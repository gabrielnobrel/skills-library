import type { NextRequest } from "next/server";
import { isAuthorized } from "@/lib/auth";
import { getPack } from "@/lib/store";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/skills/[id]/pack">) {
  if (!isAuthorized(request.headers.get("authorization"))) return new Response(null, { status: 401 });
  const data = await getPack((await ctx.params).id);
  if (!data) return new Response(null, { status: 404 });
  return new Response(data, { headers: { "Content-Type": "application/zip", "Cache-Control": "no-store" } });
}
