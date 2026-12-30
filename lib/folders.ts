import type { Folder } from "./types";

/** Texto sem acentos e em minúsculas, para comparar e buscar. */
export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name, "pt");

export const childrenOf = (folders: Folder[], parentId: string | null) =>
  folders.filter((f) => f.parentId === parentId).sort(byName);

/** Árvore achatada na ordem em que aparece na tela. */
export function flatten(folders: Folder[], parentId: string | null = null, depth = 0): { folder: Folder; depth: number }[] {
  return childrenOf(folders, parentId).flatMap((folder) => [
    { folder, depth },
    ...flatten(folders, folder.id, depth + 1),
  ]);
}

/** A própria pasta e todas as que estão dentro dela. */
export const withDescendants = (folders: Folder[], id: string): string[] => [
  id,
  ...folders.filter((f) => f.parentId === id).flatMap((f) => withDescendants(folders, f.id)),
];

/** Caminho da raiz até a pasta. */
export function pathTo(folders: Folder[], id: string | null): Folder[] {
  const folder = folders.find((f) => f.id === id);
  return folder ? [...pathTo(folders, folder.parentId), folder] : [];
}
