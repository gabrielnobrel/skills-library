import type { NextRequest } from "next/server";
import { isAuthorized } from "@/lib/auth";
import { saveSkill, UserError } from "@/lib/store";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: NextRequest) {
  if (!isAuthorized(request.headers.get("authorization"))) return fail("Entre com a senha para enviar skills.", 401);
  // Impede que outro site envie arquivos usando o seu navegador.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("Envio recusado.", 403);

  try {
    const form = await request.formData();
    const pack = form.get("pack");
    if (!(pack instanceof Blob)) return fail("Nenhum arquivo recebido.", 400);
    const field = (k: string) => String(form.get(k) ?? "");
    const id = await saveSkill({
      pack: await pack.arrayBuffer(),
      fallbackName: field("name"),
      replaceId: field("replaceId") || null,
      folderId: field("folderId") || null,
      group: form.getAll("group").map(String).slice(0, 20),
    });
    return Response.json({ id });
  } catch (e) {
    if (e instanceof UserError) return fail(e.message, 400);
    console.error(e);
    return fail("Não foi possível guardar a skill. Tente de novo.", 500);
  }
}
