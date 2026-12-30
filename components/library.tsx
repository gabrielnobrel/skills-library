"use client";

import { useSearchParams } from "next/navigation";
import { type DragEvent, startTransition, useCallback, useEffect, useOptimistic, useRef, useState } from "react";
import { deleteFolder, deleteSkills, moveSkills, updateDetails } from "@/app/actions";
import { normalize, pathTo, withDescendants } from "@/lib/folders";
import { skillsFromFile, skillsFromFolder } from "@/lib/skill-files";
import type { ActionResult, Folder, Skill } from "@/lib/types";
import { FolderDialog } from "./folder-dialog";
import { ImportDialog, type Job } from "./import-dialog";
import { Sidebar } from "./sidebar";
import { SkillDialog } from "./skill-dialog";
import { Confirm, FolderOptions, plural, StarButton } from "./ui";

const FIXED: Record<string, string> = { todas: "Todas as skills", favoritas: "Favoritas", "sem-pasta": "Sem pasta" };
type Patch = { ids: string[]; change: Partial<Skill> | null };
type Question = { title: string; text: string; confirm: () => void };

async function walk(entry: FileSystemEntry, prefix = ""): Promise<{ path: string; file: File }[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
    return [{ path: prefix + entry.name, file }];
  }
  if ([".git", "node_modules", "__MACOSX"].includes(entry.name)) return [];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const out: { path: string; file: File }[] = [];
  // readEntries devolve no máximo 100 itens por chamada.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
    if (!batch.length) return out;
    for (const child of batch) out.push(...(await walk(child, `${prefix}${entry.name}/`)));
  }
}

export function Library({ folders, skills: saved }: { folders: Folder[]; skills: Skill[] }) {
  const params = useSearchParams();
  const [skills, patch] = useOptimistic(saved, (list: Skill[], { ids, change }: Patch) =>
    change ? list.map((s) => (ids.includes(s.id) ? { ...s, ...change } : s)) : list.filter((s) => !ids.includes(s.id)));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("nome");
  const [tag, setTag] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [menu, setMenu] = useState(false);
  const [importing, setImporting] = useState<{ jobs?: Job[]; folderId: string | null } | null>(null);
  const [editing, setEditing] = useState<{ folder: Folder | null } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [toast, setToast] = useState("");
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const dragged = useRef<string[] | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const toastBox = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    if (!toast) return;
    // Popover fica acima dos diálogos abertos.
    toastBox.current?.showPopover();
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      if (e.key !== "/" || (e.target as HTMLElement).closest("input,textarea,select,dialog")) return;
      e.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  /* A pasta e a skill abertas ficam na URL: dá para voltar, recarregar e salvar o link. */
  const asked = params.get("pasta") ?? "todas";
  const view = asked in FIXED || folders.some((f) => f.id === asked) ? asked : "todas";
  const folder = folders.find((f) => f.id === view) ?? null;
  const openSkill = skills.find((s) => s.id === params.get("skill"));
  const navigate = (nextView: string, skillId?: string) => {
    const next = new URLSearchParams();
    if (nextView !== "todas") next.set("pasta", nextView);
    if (skillId) next.set("skill", skillId);
    window.history.pushState(null, "", next.size ? `?${next}` : "/");
  };
  const goTo = (next: string) => {
    navigate(next);
    setTag("");
    setPicked([]);
    setMenu(false);
  };

  const run = (work: () => Promise<ActionResult>, change?: Patch, done?: string) =>
    startTransition(async () => {
      if (change) patch(change);
      const result = await work().catch(() => ({ error: "Sem conexão com o servidor." }));
      if (result.error) notify(result.error);
      else if (done) notify(done);
    });
  const move = (ids: string[], folderId: string | null) =>
    run(() => moveSkills(ids, folderId), { ids, change: { folderId } },
      `${plural(ids.length, "skill movida", "skills movidas")} para ${folders.find((f) => f.id === folderId)?.name ?? "Sem pasta"}`);
  const details = (id: string, change: { tags?: string[]; note?: string; favorite?: boolean }) =>
    run(() => updateDetails(id, change), { ids: [id], change });
  const askDelete = (ids: string[], title: string) =>
    setQuestion({
      title,
      text: "Os arquivos saem da biblioteca de vez. Baixe uma cópia antes, se precisar.",
      confirm: () => {
        if (openSkill && ids.includes(openSkill.id)) navigate(view);
        run(() => deleteSkills(ids), { ids, change: null }, plural(ids.length, "skill excluída", "skills excluídas"));
      },
    });
  const askDeleteFolder = (f: Folder) => {
    setEditing(null);
    const parent = folders.find((x) => x.id === f.parentId);
    setQuestion({
      title: `Excluir a pasta “${f.name}”?`,
      text: `As skills e subpastas dela não são apagadas: vão para ${parent?.name ?? "a raiz da biblioteca"}.`,
      confirm: () => run(() => deleteFolder(f.id), undefined, "Pasta excluída"),
    });
  };

  const inside = folder ? withDescendants(folders, folder.id) : [];
  const inView = skills.filter((s) =>
    view === "todas" || (view === "favoritas" && s.favorite) || (view === "sem-pasta" && !s.folderId) || (s.folderId !== null && inside.includes(s.folderId)));
  const tags = [...new Set(inView.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b, "pt"));
  const activeTag = tags.includes(tag) ? tag : "";
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const listed = inView
    .filter((s) => {
      const text = normalize([s.name, s.description, s.note, ...s.tags].join(" "));
      return (!activeTag || s.tags.includes(activeTag)) && words.every((w) => text.includes(w));
    })
    .sort((a, b) => (sort === "nome" ? a.name.localeCompare(b.name, "pt") : b.updatedAt - a.updatedAt));
  const selected = picked.filter((id) => skills.some((s) => s.id === id));
  const filtering = words.length > 0 || activeTag !== "";
  const exportUrl = (ids: string[], root?: string) => `/api/export?${new URLSearchParams([...ids.map((id) => ["id", id]), ...(root ? [["root", root]] : [])])}`;

  const targetOf = (e: DragEvent) => (e.target as HTMLElement).closest<HTMLElement>("[data-drop]")?.dataset.drop ?? null;
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const dialogOpen = Boolean(importing || editing || question || openSkill);
  const onDragOver = (e: DragEvent) => {
    const target = targetOf(e);
    if (dragged.current ? target : hasFiles(e)) e.preventDefault();
    if (target !== dropTarget) setDropTarget(target);
    const over = !dragged.current && hasFiles(e) && !target && !dialogOpen;
    if (over !== fileOver) setFileOver(over);
  };
  const onDrop = (e: DragEvent) => {
    const target = targetOf(e);
    const folderId = target === "sem-pasta" ? null : target;
    setDropTarget(null);
    setFileOver(false);
    if (dragged.current) {
      e.preventDefault();
      if (target) move(dragged.current, folderId);
      dragged.current = null;
      return;
    }
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (dialogOpen) return;
    // As entradas só podem ser lidas durante o evento.
    const jobs = [...e.dataTransfer.items].filter((i) => i.kind === "file").map((i): Job => {
      const entry = i.webkitGetAsEntry();
      const file = i.getAsFile();
      return entry?.isDirectory ? async () => skillsFromFolder(await walk(entry), entry.name) : () => skillsFromFile(file!);
    });
    setImporting({ jobs, folderId: target ? folderId : (folder?.id ?? null) });
  };

  const [emptyTitle, emptyText] =
    !skills.length ? ["Sua biblioteca está vazia", "Arraste para cá arquivos .zip, .skill ou .md, ou uma pasta com várias skills. As subpastas viram pastas da biblioteca."]
    : filtering ? ["Nada encontrado", "Tente outra palavra ou veja todas as skills."]
    : view === "favoritas" ? ["Nenhuma favorita", "Use a estrela de uma skill para deixá-la aqui."]
    : ["Nenhuma skill aqui", "Arraste skills para cima do nome da pasta ou envie novas."];

  return (
    <div className="app" onDragOver={onDragOver} onDrop={onDrop}
      onDragEnd={() => { dragged.current = null; setDropTarget(null); }}
      onDragLeave={(e) => { if (!e.relatedTarget) { setFileOver(false); setDropTarget(null); } }}>
      <Sidebar folders={folders} skills={skills} view={view} dropTarget={dropTarget} open={menu} onView={goTo} onNew={() => setEditing({ folder: null })} onEdit={(f) => setEditing({ folder: f })} />
      {menu && <button className="shade" aria-label="Fechar pastas" onClick={() => setMenu(false)} />}
      <main>
        <div className="bar">
          <button className="menu" onClick={() => setMenu(true)}>Pastas</button>
          <input ref={search} className="search" type="search" aria-label="Buscar skills" placeholder="Buscar por nome, descrição, tag ou nota" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="main" onClick={() => setImporting({ folderId: folder?.id ?? null })}>Enviar skills</button>
        </div>
        <div className="head">
          <div>
            <p>{pathTo(folders, folder?.parentId ?? null).map((f) => f.name).join(" / ")}</p>
            <h2>{folder?.name ?? FIXED[view]}</h2>
          </div>
          <div className="bar">
            {listed.length > 0 && <a className="button" href={exportUrl(listed.map((s) => s.id), folder?.id)} download>Baixar .zip</a>}
            <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}><option value="nome">Nome, A a Z</option><option value="recentes">Mais recentes</option></select>
          </div>
        </div>
        {folder?.description && <p className="about">{folder.description}</p>}
        {tags.length > 0 && (
          <div className="tags">{tags.map((t) => <button key={t} aria-pressed={t === activeTag} onClick={() => setTag(t === activeTag ? "" : t)}>{t}</button>)}</div>
        )}
        <div className="grid">
          {listed.map((s) => (
            <article key={s.id} draggable className={selected.includes(s.id) ? "picked" : ""}
              onDragStart={(e) => { dragged.current = selected.includes(s.id) ? selected : [s.id]; e.dataTransfer.setData("text/plain", s.name); e.dataTransfer.effectAllowed = "move"; }}>
              <header>
                <input type="checkbox" aria-label={`Selecionar ${s.name}`} checked={selected.includes(s.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...selected, s.id] : selected.filter((id) => id !== s.id))} />
                <h3><button onClick={() => navigate(view, s.id)}>{s.name}</button></h3>
                <StarButton on={s.favorite} label={`Favoritar ${s.name}`} onClick={() => details(s.id, { favorite: !s.favorite })} />
              </header>
              <p>{s.description || "Sem descrição"}</p>
              <footer>
                {s.tags.map((t) => <span className="tag" key={t}>{t}</span>)}
                <span>{s.folderId && s.folderId !== view && `${folders.find((f) => f.id === s.folderId)?.name}, `}{plural(s.files.length, "arquivo", "arquivos")}</span>
              </footer>
            </article>
          ))}
        </div>
        {!listed.length && (
          <div className="empty">
            {!skills.length && <Shelf />}
            <h3>{emptyTitle}</h3>
            <p>{emptyText}</p>
            {!filtering && <button className="main" onClick={() => setImporting({ folderId: folder?.id ?? null })}>Enviar skills</button>}
          </div>
        )}
      </main>
      {selected.length > 0 && (
        <div className="bulk">
          <b>{plural(selected.length, "selecionada", "selecionadas")}</b>
          <select aria-label="Mover selecionadas" value="?" onChange={(e) => { move(selected, e.target.value || null); setPicked([]); }}>
            <option value="?">Mover para…</option><FolderOptions folders={folders} />
          </select>
          <a className="button" href={exportUrl(selected)} download>Baixar</a>
          <button className="bad" onClick={() => askDelete(selected, `Excluir ${plural(selected.length, "skill", "skills")}?`)}>Excluir</button>
          <button onClick={() => setPicked([])}>Limpar seleção</button>
        </div>
      )}
      {openSkill && (
        <SkillDialog key={openSkill.id} skill={openSkill} folders={folders} notify={notify} onClose={() => navigate(view)}
          onMove={(folderId) => move([openSkill.id], folderId)} onDetails={(d) => details(openSkill.id, d)} onDelete={() => askDelete([openSkill.id], `Excluir “${openSkill.name}”?`)} />
      )}
      {importing && <ImportDialog {...importing} folders={folders} skills={skills} notify={notify} onClose={() => setImporting(null)} />}
      {editing && <FolderDialog folder={editing.folder} parentId={folder?.id ?? null} folders={folders} onClose={() => setEditing(null)} onDelete={askDeleteFolder} />}
      {question && <Confirm title={question.title} text={question.text} onCancel={() => setQuestion(null)} onConfirm={() => { setQuestion(null); question.confirm(); }} />}
      {toast && <div key={toast} ref={toastBox} popover="manual" className="toast" role="status">{toast}</div>}
      {fileOver && <div className="drop">Solte para enviar à biblioteca</div>}
    </div>
  );
}

const Shelf = () => (
  <svg viewBox="0 0 340 150" aria-hidden="true">
    <path fill="#00463c" d="M20 28h34v100H20zM196 20h30v108h-30z" /><path fill="#7fb069" d="M56 44h24v84H56zM258 40h34v88h-34z" />
    <path fill="#ff6f59" d="M82 18h28v110H82z" /><path fill="#e6f5c8" d="M112 38h40v90h-40zM228 50h28v78h-28z" />
    <path fill="#2f8f7c" d="m150 33 26-7 22 98-26 6z" /><path fill="#00352e" d="M20 40h34v6H20zM112 52h40v5h-40zM196 34h30v6h-30zM258 108h34v6h-34z" />
    <path fill="#fff" d="M89 34h14v40H89zM62 56h12v24H62z" /><path fill="#8a5a3c" d="M4 128h332v12H4z" />
  </svg>
);
