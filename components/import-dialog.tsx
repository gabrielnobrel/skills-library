"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { normalize } from "@/lib/folders";
import { type FoundSkill, skillsFromFile, skillsFromFolder } from "@/lib/skill-files";
import type { Folder, Skill } from "@/lib/types";
import { FolderOptions, Modal, plural } from "./ui";
import { uploadSkill } from "./upload";

export type Job = () => Promise<FoundSkill[]>;
type Choice = "new" | "replace" | "skip";
type Item = FoundSkill & { existing?: Skill; choice: Choice };
type Props = { jobs?: Job[]; folderId: string | null; folders: Folder[]; skills: Skill[]; onClose: () => void; notify: (m: string) => void };

async function runJobs(jobs: Job[], skills: Skill[]) {
  const items: Item[] = [];
  const errors: string[] = [];
  for (const job of jobs)
    try {
      for (const found of await job()) {
        const existing = skills.find((s) => normalize(s.name) === normalize(found.name));
        const taken = items.some((i) => i.existing && i.existing === existing);
        items.push({ ...found, existing, choice: existing && !taken ? "replace" : "new" });
      }
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Um arquivo não pôde ser lido.");
    }
  return { items, error: errors.join(" ") };
}

export function ImportDialog({ jobs, folderId, folders, skills, onClose, notify }: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<"pick" | "busy" | "review" | "failed">(jobs ? "busy" : "pick");
  const [status, setStatus] = useState(jobs ? "Lendo os arquivos…" : "");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState(folderId ?? "");
  const [subfolders, setSubfolders] = useState(true);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const initial = useRef({ jobs, skills });

  const show = (r: Awaited<ReturnType<typeof runJobs>>) => {
    setItems(r.items);
    setError(r.error);
    setStatus("");
    setPhase(r.items.length ? "review" : "pick");
  };

  useEffect(() => {
    if (!initial.current.jobs) return;
    let active = true;
    runJobs(initial.current.jobs, initial.current.skills).then((r) => { if (active) show(r); });
    return () => { active = false; };
  }, []);

  const read = async (next: Job[]) => {
    if (!next.length) return;
    setPhase("busy");
    setError("");
    setStatus("Lendo os arquivos…");
    show(await runJobs(next, skills));
  };

  const save = async () => {
    setPhase("busy");
    setError("");
    const chosen = items.filter((i) => i.choice !== "skip");
    const errors: string[] = [];
    let saved = 0;
    for (const [n, item] of chosen.entries()) {
      setStatus(`Guardando ${n + 1} de ${chosen.length}: ${item.name}`);
      try {
        await uploadSkill(item.files, item.choice === "replace"
          ? { name: item.name, replaceId: item.existing!.id }
          : { name: item.name, folderId: target || null, group: subfolders ? item.group : [] });
        saved++;
      } catch (e) {
        errors.push(`${item.name}: ${(e as Error).message}`);
      }
    }
    setStatus("");
    if (saved) {
      router.refresh();
      notify(plural(saved, "skill guardada", "skills guardadas"));
    }
    if (errors.length) {
      setError(errors.join(" "));
      setPhase("failed");
    } else onClose();
  };

  const count = items.filter((i) => i.choice !== "skip").length;
  return (
    <Modal label="Enviar skills" onClose={() => { if (phase !== "busy") onClose(); }}>
      <h2>Enviar skills</h2>
      {phase === "pick" && (
        <>
          <p>Escolha arquivos .zip, .skill ou .md, ou uma pasta inteira. Um único .zip ou pasta pode trazer várias skills. Você também pode arrastar tudo para a página.</p>
          <div className="bar">
            <button className="main" onClick={() => filesInput.current?.click()}>Escolher arquivos</button>
            <button onClick={() => folderInput.current?.click()}>Escolher pasta</button>
          </div>
          <input ref={filesInput} type="file" multiple accept=".zip,.skill,.md" hidden data-testid="files"
            onChange={(e) => read([...e.target.files!].map((f) => () => skillsFromFile(f)))} />
          <input ref={folderInput} type="file" hidden data-testid="folder" {...{ webkitdirectory: "" }}
            onChange={(e) => {
              const list = [...e.target.files!].map((file) => ({ path: file.webkitRelativePath || file.name, file }));
              read(list.length ? [() => skillsFromFolder(list, list[0].path.split("/")[0])] : []);
            }} />
        </>
      )}
      <p role="status">{status}</p>
      {error && <p className="err" role="alert">{error}</p>}
      {phase === "review" && (
        <>
          <ul className="found">
            {items.map((item, n) => (
              <li key={n}>
                <div>
                  <b>{item.name}</b>
                  <small>{item.group.length > 0 && `${item.group.join(" / ")}, `}{plural(item.files.length, "arquivo", "arquivos")}{item.existing && ", já existe na biblioteca"}</small>
                </div>
                <select aria-label={`O que fazer com ${item.name}`} value={item.choice}
                  onChange={(e) => setItems(items.map((x, i) => (i === n ? { ...x, choice: e.target.value as Choice } : x)))}>
                  {item.existing && <option value="replace">Substituir</option>}
                  <option value="new">{item.existing ? "Manter as duas" : "Guardar"}</option>
                  <option value="skip">Pular</option>
                </select>
              </li>
            ))}
          </ul>
          <label>Guardar em<select value={target} onChange={(e) => setTarget(e.target.value)}><FolderOptions folders={folders} /></select></label>
          {items.some((i) => i.group.length > 0) && (
            <label className="check"><input type="checkbox" checked={subfolders} onChange={(e) => setSubfolders(e.target.checked)} />Recriar as subpastas do envio</label>
          )}
        </>
      )}
      <div className="end">
        <button disabled={phase === "busy"} onClick={onClose}>{phase === "failed" ? "Fechar" : "Cancelar"}</button>
        {phase === "review" && <button className="main" disabled={!count} onClick={save}>Guardar {plural(count, "skill", "skills")}</button>}
      </div>
    </Modal>
  );
}
