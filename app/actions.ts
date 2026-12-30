"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { isAuthorized } from "@/lib/auth";
import * as store from "@/lib/store";
import type { ActionResult } from "@/lib/types";

async function mutate(work: () => Promise<unknown>): Promise<ActionResult> {
  if (!isAuthorized((await headers()).get("authorization"))) return { error: "Entre com a senha para alterar a biblioteca." };
  try {
    await work();
  } catch (e) {
    if (e instanceof store.UserError) return { error: e.message };
    console.error(e);
    return { error: "Não foi possível salvar. Tente de novo." };
  }
  refresh();
  return {};
}

// Os argumentos chegam pela rede: os tipos do TypeScript não os garantem.
const text = (v: unknown) => (typeof v === "string" ? v : "");
const idOrNull = (v: unknown) => text(v) || null;
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 5000) : []);

export const saveFolder = async (id: string | null, name: string, parentId: string | null, description: string) =>
  mutate(() => store.saveFolder(idOrNull(id), text(name), idOrNull(parentId), text(description)));

export const deleteFolder = async (id: string) => mutate(() => store.deleteFolder(text(id)));

export const moveSkills = async (ids: string[], folderId: string | null) => mutate(() => store.moveSkills(list(ids), idOrNull(folderId)));

export const deleteSkills = async (ids: string[]) => mutate(() => store.deleteSkills(list(ids)));

export const updateDetails = async (id: string, d: { tags?: string[]; note?: string; favorite?: boolean }) =>
  mutate(() =>
    store.updateDetails(text(id), {
      tags: d?.tags === undefined ? undefined : list(d.tags),
      note: d?.note === undefined ? undefined : text(d.note),
      favorite: d?.favorite === undefined ? undefined : Boolean(d.favorite),
    }),
  );
