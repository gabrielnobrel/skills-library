"use client";

import { type FormEvent, useState } from "react";
import { saveFolder } from "@/app/actions";
import { withDescendants } from "@/lib/folders";
import type { Folder } from "@/lib/types";
import { FolderOptions, Modal } from "./ui";

type Props = { folder: Folder | null; parentId: string | null; folders: Folder[]; onClose: () => void; onDelete: (f: Folder) => void };

export function FolderDialog({ folder, parentId, folders, onClose, onDelete }: Props) {
  const [name, setName] = useState(folder?.name ?? "");
  const [description, setDescription] = useState(folder?.description ?? "");
  const [parent, setParent] = useState((folder ? folder.parentId : parentId) ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const title = folder ? "Editar pasta" : "Nova pasta";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const result = await saveFolder(folder?.id ?? null, name, parent || null, description).catch(() => ({ error: "Sem conexão com o servidor." }));
    setSaving(false);
    if (result.error) setError(result.error);
    else onClose();
  };

  return (
    <Modal label={title} onClose={onClose}>
      <h2>{title}</h2>
      <form onSubmit={submit}>
        <label>Nome<input value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} /></label>
        <label>Descrição
          <textarea value={description} maxLength={1000} rows={3} placeholder="Quais skills ficam nesta pasta e para que servem" onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>Dentro de
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <FolderOptions folders={folders} root="Raiz da biblioteca" exclude={folder ? withDescendants(folders, folder.id) : []} />
          </select>
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="end">
          {folder && <button type="button" className="bad" onClick={() => onDelete(folder)}>Excluir pasta</button>}
          <button type="button" onClick={onClose}>Cancelar</button>
          <button className="main" disabled={saving}>Salvar</button>
        </div>
      </form>
    </Modal>
  );
}
