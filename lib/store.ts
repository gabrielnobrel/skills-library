import "server-only";
import { randomUUID } from "node:crypto";
import type { QueryResultRow } from "pg";
import { run, transaction } from "./db";
import { normalize, withDescendants } from "./folders";
import { decode, isSkillMd, MAX_PACK_BYTES, parseFrontmatter, readZip } from "./skill-files";
import type { Folder, Skill } from "./types";

/** Erro cuja mensagem pode ser mostrada a quem está usando. */
export class UserError extends Error {}

const toSkill = (r: QueryResultRow): Skill => ({
  id: String(r.id),
  name: String(r.name),
  description: String(r.description),
  folderId: r.folder_id === null ? null : String(r.folder_id),
  tags: JSON.parse(String(r.tags)),
  note: String(r.note),
  favorite: Boolean(r.favorite),
  files: JSON.parse(String(r.files)),
  size: Number(r.size),
  updatedAt: Number(r.updated_at),
});

export const listSkills = async () => (await run("SELECT * FROM skills")).rows.map(toSkill);

export const listFolders = async (): Promise<Folder[]> =>
  (await run("SELECT id, name, description, parent_id FROM folders")).rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description),
    parentId: r.parent_id === null ? null : String(r.parent_id),
  }));

export async function getPack(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const row = (await run("SELECT data FROM packs WHERE skill_id = $1", [id])).rows[0];
  return row ? (row.data as Uint8Array<ArrayBuffer>) : null;
}

async function requireFolder(id: string | null) {
  if (id && !(await run("SELECT 1 FROM folders WHERE id = $1", [id])).rows.length) throw new UserError("Essa pasta não existe mais.");
}

/** Cria ou edita uma pasta e devolve o id. */
export async function saveFolder(id: string | null, rawName: string, parentId: string | null, rawDescription = ""): Promise<string> {
  const name = rawName.trim().slice(0, 80);
  if (!name) throw new UserError("Dê um nome à pasta.");
  const description = rawDescription.trim().slice(0, 1000);
  await requireFolder(id);
  await requireFolder(parentId);
  const folders = await listFolders();
  if (id && parentId && withDescendants(folders, id).includes(parentId)) throw new UserError("Uma pasta não pode ficar dentro dela mesma.");
  if (folders.some((f) => f.id !== id && f.parentId === parentId && normalize(f.name) === normalize(name)))
    throw new UserError("Já existe uma pasta com esse nome nesse lugar.");
  if (id) {
    await run("UPDATE folders SET name = $1, description = $2, parent_id = $3 WHERE id = $4", [name, description, parentId, id]);
    return id;
  }
  const newId = randomUUID();
  await run("INSERT INTO folders (id, name, description, parent_id, created_at) VALUES ($1, $2, $3, $4, $5)", [newId, name, description, parentId, Date.now()]);
  return newId;
}

/** Apaga só a pasta: o que está nela sobe um nível. */
export async function deleteFolder(id: string) {
  const parent = (await run("SELECT parent_id FROM folders WHERE id = $1", [id])).rows[0]?.parent_id ?? null;
  await transaction([
    { sql: "UPDATE folders SET parent_id = $1 WHERE parent_id = $2", args: [parent, id] },
    { sql: "UPDATE skills SET folder_id = $1 WHERE folder_id = $2", args: [parent, id] },
    { sql: "DELETE FROM folders WHERE id = $1", args: [id] },
  ]);
}

/** Encontra ou cria a sequência de subpastas e devolve o id da última. */
export async function ensureFolderPath(base: string | null, names: string[]): Promise<string | null> {
  let parent = base;
  for (const raw of names) {
    const name = raw.trim().slice(0, 80);
    if (!name) continue;
    const found = (await listFolders()).find((f) => f.parentId === parent && normalize(f.name) === normalize(name));
    parent = found ? found.id : await saveFolder(null, name, parent);
  }
  return parent;
}

type SaveInput = { pack: ArrayBuffer; fallbackName: string; replaceId: string | null; folderId: string | null; group: string[] };

export async function saveSkill({ pack, fallbackName, replaceId, folderId, group }: SaveInput): Promise<string> {
  if (pack.byteLength > MAX_PACK_BYTES) throw new UserError("A skill passa de 4 MB compactada.");
  const files = await readZip(pack).catch(() => {
    throw new UserError("O arquivo enviado não é um .zip válido.");
  });
  const main = files.find((f) => isSkillMd(f.path));
  if (!main) throw new UserError("Falta o SKILL.md.");

  const meta = parseFrontmatter(decode(main.data));
  const name = (meta.name || fallbackName || "Skill sem nome").slice(0, 120);
  const description = (meta.description ?? "").slice(0, 4000);
  const list = JSON.stringify(files.map((f) => ({ path: f.path, size: f.data.length })));
  const now = Date.now();

  if (replaceId) {
    if (!(await run("SELECT 1 FROM skills WHERE id = $1", [replaceId])).rows.length) throw new UserError("Essa skill não existe mais.");
    await transaction([
      {
        sql: "UPDATE skills SET name = $1, description = $2, files = $3, size = $4, updated_at = $5 WHERE id = $6",
        args: [name, description, list, pack.byteLength, now, replaceId],
      },
      { sql: "UPDATE packs SET data = $1 WHERE skill_id = $2", args: [Buffer.from(pack), replaceId] },
    ]);
    return replaceId;
  }

  await requireFolder(folderId);
  const target = await ensureFolderPath(folderId, group);
  const id = randomUUID();
  await transaction([
    {
      sql: "INSERT INTO skills (id, name, description, folder_id, files, size, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      args: [id, name, description, target, list, pack.byteLength, now, now],
    },
    { sql: "INSERT INTO packs (skill_id, data) VALUES ($1, $2)", args: [id, Buffer.from(pack)] },
  ]);
  return id;
}

export async function moveSkills(ids: string[], folderId: string | null) {
  await requireFolder(folderId);
  if (ids.length) await run("UPDATE skills SET folder_id = $1 WHERE id = ANY($2)", [folderId, ids]);
}

export async function deleteSkills(ids: string[]) {
  if (ids.length)
    await transaction([
      { sql: "DELETE FROM packs WHERE skill_id = ANY($1)", args: [ids] },
      { sql: "DELETE FROM skills WHERE id = ANY($1)", args: [ids] },
    ]);
}

export async function updateDetails(id: string, d: { tags?: string[]; note?: string; favorite?: boolean }) {
  if (d.tags) {
    const tags = [...new Set(d.tags.map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
    await run("UPDATE skills SET tags = $1 WHERE id = $2", [JSON.stringify(tags), id]);
  }
  if (d.note !== undefined) await run("UPDATE skills SET note = $1 WHERE id = $2", [d.note.slice(0, 4000), id]);
  if (d.favorite !== undefined) await run("UPDATE skills SET favorite = $1 WHERE id = $2", [d.favorite, id]);
}
