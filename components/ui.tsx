"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { flatten } from "@/lib/folders";
import type { Folder } from "@/lib/types";

const PATHS = {
  all: "M4 5h4v15H4zM10 5h4v15h-4zM16.5 6l3.5-1 2 14-3.500 1z",
  star: "m12 3 2.7 5.8 6.3.8-4.600 4.300 1.200 6.200-5.600-3.100-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z",
  tray: "M3 13h5l1.500 3h5L16 13h5M3 13l3-8h12l3 8v6H3z",
  folder: "M3 6h6l2 2h10v11H3z",
};

export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const StarButton = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => (
  <button className={on ? "star on" : "star"} aria-pressed={on} aria-label={label} onClick={onClick}><Icon name="star" /></button>
);

/** Diálogo nativo. onClose devolve false para impedir o fechamento por Esc. */
export function Modal({ children, onClose, className, label }: { children: ReactNode; onClose: () => void | false; className?: string; label: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={className} aria-label={label} onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}

export function FolderOptions({ folders, root = "Sem pasta", exclude = [] }: { folders: Folder[]; root?: string; exclude?: string[] }) {
  return (
    <>
      <option value="">{root}</option>
      {flatten(folders).filter(({ folder }) => !exclude.includes(folder.id)).map(({ folder, depth }) => (
        <option key={folder.id} value={folder.id}>{"\u2003".repeat(depth) + folder.name}</option>
      ))}
    </>
  );
}

export function Confirm({ title, text, onCancel, onConfirm }: { title: string; text: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal label={title} onClose={onCancel}>
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="end"><button onClick={onCancel}>Cancelar</button><button className="bad" onClick={onConfirm}>Excluir</button></div>
    </Modal>
  );
}
