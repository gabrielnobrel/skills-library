import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Sem APP_PASSWORD o acesso é livre, o que só serve para uso local. */
export function isAuthorized(authorization: string | null): boolean {
  const password = process.env.APP_PASSWORD;
  if (!password) return !process.env.VERCEL;
  if (!authorization?.startsWith("Basic ")) return false;
  const credentials = Buffer.from(authorization.slice(6), "base64").toString("utf8");
  const given = credentials.slice(credentials.indexOf(":") + 1);
  return timingSafeEqual(digest(given), digest(password));
}
