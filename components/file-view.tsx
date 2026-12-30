"use client";

import { type MouseEvent, useEffect, useRef } from "react";
import { parseFrontmatter, type RawFile } from "@/lib/skill-files";

const imageType = (path: string) => /\.(png|jpe?g|gif|webp)$/i.exec(path)?.[1].toLowerCase().replace("jpg", "jpeg");

/** Texto do arquivo, ou null se for binário. */
export function textOf(file: RawFile): string | null {
  if (imageType(file.path)) return null;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(file.data);
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}

export function FileView({ file, onNavigate }: { file: RawFile; onNavigate: (path: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current!;
    const text = textOf(file);
    const image = imageType(file.path);
    let active = true;
    let url = "";
    if (image) {
      url = URL.createObjectURL(new Blob([file.data as Uint8Array<ArrayBuffer>], { type: `image/${image}` }));
      const img = new Image();
      img.alt = file.path;
      img.src = url;
      box.replaceChildren(img);
    } else if (text === null) box.textContent = "Este arquivo não é de texto. Baixe o .zip para usá-lo.";
    else if (/\.(md|markdown)$/i.test(file.path))
      Promise.all([import("marked"), import("dompurify")]).then(([{ marked }, { default: DOMPurify }]) => {
        if (!active) return;
        // O conteúdo vem de arquivos de terceiros: nunca entra na página sem passar pelo DOMPurify.
        box.innerHTML = DOMPurify.sanitize(marked.parse(parseFrontmatter(text).body, { async: false }), {
          FORBID_TAGS: ["style", "form", "button", "textarea", "select", "svg", "math"],
          FORBID_ATTR: ["style", "class", "id", "name", "color", "bgcolor"],
        });
      });
    else {
      const pre = document.createElement("pre");
      pre.textContent = text;
      box.replaceChildren(pre);
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const follow = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a");
    if (!link) return;
    const href = link.getAttribute("href") ?? "";
    if (/^https?:\/\//i.test(href)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      return;
    }
    e.preventDefault();
    try {
      onNavigate(decodeURIComponent(new URL(href, `https://skill.invalid/${file.path}`).pathname.slice(1)));
    } catch {
      // Link malformado no arquivo: ignora.
    }
  };

  return <div className="view" ref={ref} onClick={follow} />;
}
