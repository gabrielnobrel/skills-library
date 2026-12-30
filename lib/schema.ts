/** Esquema do Postgres. Usado pela aplicação e por scripts/import-sqlite.ts. */
export const SCHEMA = `
  -- Evita que dois processos criem as tabelas ao mesmo tempo.
  SELECT pg_advisory_xact_lock(727466001);
  CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', parent_id TEXT,
    created_at BIGINT NOT NULL);
  CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', folder_id TEXT,
    tags TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', favorite BOOLEAN NOT NULL DEFAULT FALSE,
    files TEXT NOT NULL, size INTEGER NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
  -- O .zip fica em tabela própria para a listagem não carregar os arquivos.
  CREATE TABLE IF NOT EXISTS packs (skill_id TEXT PRIMARY KEY, data BYTEA NOT NULL);
`;
