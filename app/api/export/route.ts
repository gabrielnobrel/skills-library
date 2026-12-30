import { PassThrough, Readable } from "node:stream";
import JSZip from "jszip";
import type { NextRequest } from "next/server";
import { isAuthorized } from "@/lib/auth";
import { pathTo } from "@/lib/folders";
import { readZip } from "@/lib/skill-files";
import { getPack, listFolders, listSkills } from "@/lib/store";

const safe = (s: string) => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").replace(/^\.+/, "").trim() || "skill";

/** ?id=…&id=… escolhe as skills (sem id, todas); ?root=… é a pasta de onde partem os caminhos. */
export async function GET(request: NextRequest) {
  if (!isAuthorized(request.headers.get("authorization"))) return new Response(null, { status: 401 });
  const params = request.nextUrl.searchParams;
  const ids = params.getAll("id");
  const [folders, all] = await Promise.all([listFolders(), listSkills()]);
  const chosen = ids.length ? all.filter((s) => ids.includes(s.id)) : all;
  if (!chosen.length) return new Response("Nenhuma skill encontrada.", { status: 404 });

  const root = pathTo(folders, params.get("root"));
  const skip = Math.max(0, root.length - 1);
  const zip = new JSZip();
  const used = new Set<string>();
  for (const skill of chosen) {
    const pack = await getPack(skill.id);
    if (!pack) continue;
    const parents = chosen.length > 1 ? pathTo(folders, skill.folderId).slice(skip).map((f) => safe(f.name)) : [];
    const base = [...parents, safe(skill.name)].join("/");
    let dir = base;
    for (let n = 2; used.has(dir.toLowerCase()); n++) dir = `${base}-${n}`;
    used.add(dir.toLowerCase());
    for (const f of await readZip(pack)) zip.file(`${dir}/${f.path}`, f.data);
  }

  const name = chosen.length === 1 ? chosen[0].name : (root.at(-1)?.name ?? "Biblioteca de skills");
  // O stream do JSZip é de um formato antigo; PassThrough o converte para o do Node.
  const stream = zip.generateNodeStream({ compression: "DEFLATE", streamFiles: true }).pipe(new PassThrough());
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="skills.zip"; filename*=UTF-8''${encodeURIComponent(safe(name) + ".zip")}`,
      "Cache-Control": "no-store",
    },
  });
}
