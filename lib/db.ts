import "server-only";
import { Pool, type QueryResultRow } from "pg";
import { SCHEMA } from "./schema";

export type Statement = { sql: string; args: unknown[] };

async function open(): Promise<Pool> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL com a string de conexão do Neon (veja .env.example).");
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 15_000 });
  // O Neon encerra conexões ociosas ao suspender; sem este ouvinte o processo cairia.
  pool.on("error", (e) => console.error("Conexão ociosa com o banco encerrada:", e.message));
  try {
    // Várias instruções em uma única consulta rodam como uma transação.
    await pool.query(SCHEMA);
  } catch (e) {
    await pool.end();
    throw e;
  }
  return pool;
}

const cache = globalThis as unknown as { libraryPool?: Promise<Pool> };

function db(): Promise<Pool> {
  cache.libraryPool ??= open().catch((e) => {
    cache.libraryPool = undefined;
    throw e;
  });
  return cache.libraryPool;
}

export const run = async (sql: string, args: unknown[] = []) => (await db()).query<QueryResultRow>(sql, args);

/** Executa tudo ou nada. */
export async function transaction(statements: Statement[]) {
  const client = await (await db()).connect();
  let broken = false;
  try {
    await client.query("BEGIN");
    for (const { sql, args } of statements) await client.query(sql, args);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => (broken = true));
    throw e;
  } finally {
    // Se nem o ROLLBACK funcionou, a conexão é descartada.
    client.release(broken);
  }
}
