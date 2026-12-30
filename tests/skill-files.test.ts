import assert from "node:assert/strict";
import { test } from "node:test";
import { flatten, pathTo, withDescendants } from "../lib/folders.ts";
import { parseFrontmatter, readZip, skillsFromFile, skillsFromFolder, splitSkills, writeZip } from "../lib/skill-files.ts";

const bytes = (s: string) => new TextEncoder().encode(s);
const md = (name: string) => bytes(`---\nname: ${name}\ndescription: d\n---\n# ${name}`);

test("lê o cabeçalho com dois-pontos, bloco e aspas", () => {
  assert.equal(parseFrontmatter("---\nname: a\ndescription: Use quando: x\n---\ncorpo").description, "Use quando: x");
  assert.equal(parseFrontmatter("---\ndescription: >\n  uma\n  duas\nname: b\n---\n").description, "uma duas");
  assert.equal(parseFrontmatter('---\nname: "a \\"b\\""\n---\n').name, 'a "b"');
  assert.deepEqual(parseFrontmatter("sem cabeçalho"), { body: "sem cabeçalho" });
});

test("separa várias skills e ignora SKILL.md aninhado", () => {
  const found = splitSkills([
    { path: "Marketing/post/SKILL.md", data: md("post") },
    { path: "Marketing/post/exemplos/x/SKILL.md", data: md("x") },
    { path: "Marketing/leia.txt", data: bytes("fora") },
    { path: "voz/SKILL.md", data: bytes("sem nome") },
  ], "envio");
  assert.deepEqual(found.map((s) => [s.name, s.group, s.files.length]), [["voz", [], 1], ["post", ["Marketing"], 2]]);
});

test("abre .zip, .skill dentro de pasta e recusa o resto", async () => {
  const zip = await writeZip([{ path: "a/SKILL.md", data: md("a") }, { path: "__MACOSX/a/SKILL.md", data: md("lixo") }]);
  assert.equal((await readZip(zip)).length, 1);
  const found = await skillsFromFolder([{ path: "minhas/sub/a.skill", file: new File([zip], "a.skill") }], "minhas");
  assert.deepEqual(found.map((s) => [s.name, s.group]), [["a", ["minhas", "sub"]]]);
  await assert.rejects(skillsFromFile(new File(["x"], "ruim.zip")), /não abriu como .zip/);
  await assert.rejects(skillsFromFile(new File(["x"], "foto.png")), /envie .zip/);
});

test("percorre a árvore de pastas", () => {
  const f = [{ id: "2", name: "B", description: "", parentId: "1" }, { id: "1", name: "A", description: "", parentId: null }];
  assert.deepEqual(flatten(f).map((x) => [x.folder.id, x.depth]), [["1", 0], ["2", 1]]);
  assert.deepEqual(withDescendants(f, "1"), ["1", "2"]);
  assert.deepEqual(pathTo(f, "2").map((x) => x.name), ["A", "B"]);
});
