import { type NextRequest, NextResponse } from "next/server";
import { isAuthorized } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (isAuthorized(request.headers.get("authorization"))) return NextResponse.next();
  if (!process.env.APP_PASSWORD) return new NextResponse("Defina APP_PASSWORD para publicar a biblioteca.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse("Senha necessária.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Biblioteca de skills", charset="UTF-8"', "Content-Type": "text/plain; charset=utf-8" } });
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
