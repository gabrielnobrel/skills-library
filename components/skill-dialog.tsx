"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isSkillMd, type RawFile, readZip } from "@/lib/skill-files";
import type { Folder, Skill } from "@/lib/types";
import { FileView, textOf } from "./file-view";
import { FolderOptions, Modal, StarButton } from "./ui";
import { uploadSkill } from "./upload";

type Details = { tags?: string[]; note?: string; favorite?: boolean };
type Props = {
  skill: Skill; folders: Folder[]; onClose: () => void; notify: (m: string) => void;
  onMove: (folderId: string | null) => void; onDetails: (d: Details) => void; onDelete: () => void;
};

const order = (a: RawFile, b: RawFile) => Number(isSkillMd(b.path)) - Number(isSkillMd(a.path)) || a.path.localeCompare(b.path);

export function SkillDialog({ skill, folders, onClose, notify, onMove, onDetails, onDelete }: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<RawFile[]>([]);
  const [status, setStatus] = useState("Abrindo os arquivos…");
  const [path, setPath] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tags, setTags] = useState(skill.tags.join(", "));
  const [note, setNote] = useState(skill.note);

  useEffect(() => {
    let active = true;
    (async () => {
      const response = await fetch(`/api/skills/${skill.id}/pack`);
      if (!response.ok) throw new Error();
      const list = (await readZip(await response.arrayBuffer())).sort(order);
      if (!active) return;
      setFiles(list);
      setPath(list[0].path);
      setStatus("");
    })().catch(() => { if (active) setStatus("Não foi possível abrir os arquivos. Feche e tente de novo."); });
    return () => { active = false; };
  }, [skill.id]);

  const file = files.find((f) => f.path === path);
  const text = file ? textOf(file) : null;
  const dirty = draft !== null && draft !== text;

  const close = () => {
    if (dirty) notify("Salve ou descarte a edição antes de fechar.");
    else if (!saving) onClose();
  };
  const open = (next: string) => {
    if (!files.some((f) => f.path === next)) return;
    if (dirty || saving) return notify("Salve ou descarte a edição antes de trocar de arquivo.");
    setDraft(null);
    setPath(next);
  };
  const saveFile = async () => {
    setSaving(true);
    const next = files.map((f) => (f.path === path ? { path, data: new TextEncoder().encode(draft!) } : f));
    try {
      await uploadSkill(next, { name: skill.name, replaceId: skill.id });
      setFiles(next);
      setDraft(null);
      router.refresh();
      notify("Arquivo salvo");
    } catch (e) {
      notify(`Não salvou: ${(e as Error).message}`);
    }
    setSaving(false);
  };
  const copy = () => navigator.clipboard.writeText(draft ?? text ?? "").then(() => notify("Conteúdo copiado"), () => notify("O navegador não permitiu copiar."));

  return (
    <Modal label={skill.name} className="sheet" onClose={close}>
      <header>
        <h2>{skill.name}</h2>
        <StarButton on={skill.favorite} label="Favorita" onClick={() => onDetails({ favorite: !skill.favorite })} />
        <button onClick={close}>Fechar</button>
      </header>
      <p className="desc">{skill.description || "Sem descrição"}</p>
      <div className="bar">
        <a className="button main" href={`/api/export?id=${skill.id}`} download>Baixar .zip</a>
        {text !== null && <button onClick={copy}>Copiar arquivo</button>}
        {text !== null && <button disabled={draft !== null} onClick={() => setDraft(text)}>Editar arquivo</button>}
        <button className="bad" onClick={onDelete}>Excluir</button>
      </div>
      <div className="two">
        <label>Pasta<select value={skill.folderId ?? ""} onChange={(e) => onMove(e.target.value || null)}><FolderOptions folders={folders} /></select></label>
        <label>Tags, separadas por vírgula
          <input value={tags} onChange={(e) => setTags(e.target.value)}
            onBlur={() => { if (tags !== skill.tags.join(", ")) onDetails({ tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }); }} />
        </label>
      </div>
      <label>Nota pessoal
        <textarea rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== skill.note) onDetails({ note }); }} />
      </label>
      <div className="files">
        {files.map((f) => <button key={f.path} className={f.path === path ? "on" : ""} onClick={() => open(f.path)}>{f.path}</button>)}
      </div>
      {status && <p role="status">{status}</p>}
      {file && draft === null && <FileView file={file} onNavigate={open} />}
      {draft !== null && (
        <>
          <textarea className="editor" aria-label={`Conteúdo de ${path}`} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="end">
            <button disabled={saving} onClick={() => setDraft(null)}>Descartar</button>
            <button className="main" disabled={saving} onClick={saveFile}>Salvar arquivo</button>
          </div>
        </>
      )}
    </Modal>
  );
}
