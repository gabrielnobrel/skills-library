import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Library } from "@/components/library";
import { isAuthorized } from "@/lib/auth";
import { listFolders, listSkills } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={<p className="loading">Abrindo a biblioteca…</p>}>
      <LibraryData />
    </Suspense>
  );
}

async function LibraryData() {
  await connection();
  if (!isAuthorized((await headers()).get("authorization"))) return <p className="loading">Senha necessária.</p>;
  const [folders, skills] = await Promise.all([listFolders(), listSkills()]);
  return <Library folders={folders} skills={skills} />;
}
