import { MAX_PACK_BYTES, type RawFile, writeZip } from "@/lib/skill-files";

type Options = { name: string; replaceId?: string; folderId?: string | null; group?: string[] };

/** Compacta e envia uma skill. Lança Error com mensagem pronta para a tela. */
export async function uploadSkill(files: RawFile[], { name, replaceId, folderId, group = [] }: Options) {
  const zip = await writeZip(files);
  if (zip.length > MAX_PACK_BYTES) throw new Error("a skill passa de 4 MB compactada.");
  const form = new FormData();
  form.set("pack", new Blob([zip], { type: "application/zip" }), "skill.zip");
  form.set("name", name);
  if (replaceId) form.set("replaceId", replaceId);
  if (folderId) form.set("folderId", folderId);
  for (const g of group) form.append("group", g);
  let response: Response;
  try {
    response = await fetch("/api/skills", { method: "POST", body: form });
  } catch {
    throw new Error("sem conexão com o servidor.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "não foi possível guardar a skill.");
  }
}
