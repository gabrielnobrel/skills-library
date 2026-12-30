"use client";

import { flatten, withDescendants } from "@/lib/folders";
import type { Folder, Skill } from "@/lib/types";
import { Icon } from "./ui";

type Props = {
  folders: Folder[]; skills: Skill[]; view: string; dropTarget: string | null; open: boolean;
  onView: (v: string) => void; onNew: () => void; onEdit: (f: Folder) => void;
};

export function Sidebar({ folders, skills, view, dropTarget, open, onView, onNew, onEdit }: Props) {
  const row = (id: string, name: string, icon: "all" | "star" | "tray" | "folder", count: number, depth = 0, folder?: Folder) => (
    <div key={id} data-drop={folder || id === "sem-pasta" ? id : undefined} style={{ paddingInlineStart: Math.min(depth, 6) * 14 }}
      className={`row${view === id ? " on" : ""}${dropTarget === id ? " over" : ""}`}>
      <button aria-current={view === id || undefined} onClick={() => onView(id)}><Icon name={icon} /><span>{name}</span><small>{count}</small></button>
      {folder && <button className="dots" aria-label={`Editar pasta ${name}`} onClick={() => onEdit(folder)}>⋯</button>}
    </div>
  );
  return (
    <aside className={open ? "open" : ""}>
      <h1>Biblioteca de skills</h1>
      {row("todas", "Todas as skills", "all", skills.length)}
      {row("favoritas", "Favoritas", "star", skills.filter((s) => s.favorite).length)}
      {row("sem-pasta", "Sem pasta", "tray", skills.filter((s) => !s.folderId).length)}
      <h2>Pastas <button onClick={onNew}>Nova pasta</button></h2>
      {flatten(folders).map(({ folder, depth }) => {
        const inside = withDescendants(folders, folder.id);
        return row(folder.id, folder.name, "folder", skills.filter((s) => s.folderId && inside.includes(s.folderId)).length, depth, folder);
      })}
    </aside>
  );
}
