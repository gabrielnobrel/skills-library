import JSZip from "jszip";

export type RawFile = { path: string; data: Uint8Array };
export type FoundSkill = { name: string; files: RawFile[]; group: string[] };

/** Cabe no limite de 4,5 MB por requisição das funções da Vercel. */
export const MAX_PACK_BYTES = 4_000_000;
const MAX_UNPACKED_BYTES = 100_000_000;

export const isSkillMd = (path: string) => /^skill\.md$/i.test(path);
const isArchive = (path: string) => /\.(zip|skill)$/i.test(path);
const isJunk = (path: string) => /(^|\/)(__MACOSX|\.git|node_modules|\.DS_Store|Thumbs\.db)(\/|$)/.test(path);
export const decode = (data: Uint8Array) => new TextDecoder().decode(data);

/** Lê name e description do cabeçalho. Tolera YAML inválido, comum em descrições com dois-pontos. */
export function parseFrontmatter(md: string): { name?: string; description?: string; body: string } {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(md);
  if (!match) return { body: md };
  const out: { name?: string; description?: string; body: string } = { body: md.slice(match[0].length) };
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const field = /^(name|description):\s*(.*)$/.exec(lines[i]);
    if (!field) continue;
    const first = field[2].trim();
    const parts = /^[|>][+-]?\d?$/.test(first) ? [] : [first];
    while (i + 1 < lines.length && /^(\s+\S|\s*$)/.test(lines[i + 1])) parts.push(lines[++i].trim());
    let value = parts.join(" ").replace(/\s+/g, " ").trim();
    if (/^".*"$/.test(value)) value = value.slice(1, -1).replace(/\\(["\\])/g, "$1");
    else if (/^'.*'$/.test(value)) value = value.slice(1, -1).replace(/''/g, "'");
    out[field[1] as "name" | "description"] = value;
  }
  return out;
}

/** Cada pasta com um SKILL.md é uma skill; se houver uma dentro da outra, vale a de fora. */
export function splitSkills(files: RawFile[], fallbackName: string): FoundSkill[] {
  const dirs = files
    .filter((f) => isSkillMd(f.path.split("/").pop()!))
    .map((f) => f.path.slice(0, f.path.lastIndexOf("/") + 1))
    .sort((a, b) => a.length - b.length);
  const roots: string[] = [];
  for (const dir of dirs) if (!roots.some((r) => dir.startsWith(r))) roots.push(dir);

  return roots.map((root) => {
    const own = files.filter((f) => f.path.startsWith(root)).map((f) => ({ path: f.path.slice(root.length), data: f.data }));
    const segments = root.split("/").filter(Boolean);
    const { name } = parseFrontmatter(decode(own.find((f) => isSkillMd(f.path))!.data));
    return { name: name || segments.at(-1) || fallbackName, files: own, group: segments.slice(0, -1) };
  });
}

export async function readZip(data: Blob | ArrayBuffer | Uint8Array): Promise<RawFile[]> {
  const zip = await JSZip.loadAsync(data);
  const files: RawFile[] = [];
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || isJunk(entry.name)) continue;
    const content = await entry.async("uint8array");
    total += content.length;
    if (total > MAX_UNPACKED_BYTES) throw new Error("O conteúdo do .zip é grande demais.");
    files.push({ path: entry.name, data: content });
  }
  return files;
}

export async function writeZip(files: RawFile[]): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.data);
  return new Uint8Array(await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }));
}

/** Skills contidas em um arquivo solto: .zip, .skill ou .md. */
export async function skillsFromFile(file: File): Promise<FoundSkill[]> {
  const base = file.name.replace(/\.[^.]+$/, "");
  if (isArchive(file.name)) {
    let files: RawFile[];
    try {
      files = await readZip(await file.arrayBuffer());
    } catch (e) {
      const tooBig = e instanceof Error && e.message.startsWith("O conteúdo");
      throw new Error(`${file.name}: ${tooBig ? "o conteúdo é grande demais" : "o arquivo não abriu como .zip"}.`);
    }
    const found = splitSkills(files, base);
    if (!found.length) throw new Error(`${file.name}: nenhum SKILL.md encontrado.`);
    return found;
  }
  if (/\.md$/i.test(file.name)) {
    const data = new Uint8Array(await file.arrayBuffer());
    const name = parseFrontmatter(decode(data)).name || (isSkillMd(file.name) ? "Skill sem nome" : base);
    return [{ name, files: [{ path: "SKILL.md", data }], group: [] }];
  }
  throw new Error(`${file.name}: envie .zip, .skill, .md ou uma pasta.`);
}

/** Skills contidas em uma pasta, inclusive dentro de .zip e .skill guardados nela. */
export async function skillsFromFolder(entries: { path: string; file: File }[], name: string): Promise<FoundSkill[]> {
  const files: RawFile[] = [];
  let total = 0;
  for (const { path, file } of entries) {
    if (isJunk(path)) continue;
    total += file.size;
    if (total > MAX_UNPACKED_BYTES) throw new Error(`${name}: a pasta é grande demais.`);
    files.push({ path, data: new Uint8Array(await file.arrayBuffer()) });
  }
  const found = splitSkills(files, name);
  const inside = new Set(found.flatMap((s) => s.files.map((f) => f.data)));
  for (const f of files) {
    if (!isArchive(f.path) || inside.has(f.data)) continue;
    const segments = f.path.split("/");
    const fileName = segments.pop()!;
    const nested = await skillsFromFile(new File([f.data as Uint8Array<ArrayBuffer>], fileName));
    found.push(...nested.map((s) => ({ ...s, group: [...segments, ...s.group] })));
  }
  if (!found.length) throw new Error(`${name}: nenhum SKILL.md encontrado.`);
  return found;
}
