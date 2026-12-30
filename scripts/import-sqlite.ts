/** Copia a biblioteca antiga (data/library.db) para o Postgres de DATABASE_URL. O arquivo só é lido. */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Client } from "pg";
import { SCHEMA } from "../lib/schema.ts";

const file = process.argv[2] ?? "data/library.db";
if (!existsSync(file)) throw new Error(`Não encontrei ${file}.`);
if (!process.env.DATABASE_URL) throw new Error("Defina DATABASE_URL em .env.local.");

const old = new DatabaseSync(file, { readOnly: true });
const client = new Client({ connectionString: process.env.DATABASE_URL });

async function copy(table: string, key: string, columns: string[], convert: (row: Record<string, unknown>) => unknown[]) {
  const all = old.prepare(`SELECT * FROM ${table}`).all();
  const slots = columns.map((_, i) => `$${i + 1}`).join(", ");
  let added = 0;
  for (const row of all) {
    const result = await client.query(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${slots}) ON CONFLICT (${key}) DO NOTHING`,
      convert(row),
    );
    added += result.rowCount ?? 0;
  }
  console.log(`${table}: ${added} de ${all.length} copiados${added < all.length ? " (os demais já existiam)" : ""}`);
}

await client.connect();
try {
  await client.query(SCHEMA);
  await client.query("BEGIN");
  await copy("folders", "id", ["id", "name", "description", "parent_id", "created_at"], (r) => [
    r.id, r.name, r.description ?? "", r.parent_id, r.created_at,
  ]);
  await copy(
    "skills",
    "id",
    ["id", "name", "description", "folder_id", "tags", "note", "favorite", "files", "size", "created_at", "updated_at"],
    (r) => [r.id, r.name, r.description, r.folder_id, r.tags, r.note, Boolean(r.favorite), r.files, r.size, r.created_at, r.updated_at],
  );
  await copy("packs", "skill_id", ["skill_id", "data"], (r) => [r.skill_id, Buffer.from(r.data as Uint8Array)]);
  await client.query("COMMIT");
} finally {
  // Sem COMMIT, fechar a conexão desfaz tudo.
  await client.end();
  old.close();
}
