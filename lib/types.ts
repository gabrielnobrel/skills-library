export type Folder = { id: string; name: string; description: string; parentId: string | null };

export type SkillFile = { path: string; size: number };

export type Skill = {
  id: string;
  name: string;
  description: string;
  folderId: string | null;
  tags: string[];
  note: string;
  favorite: boolean;
  files: SkillFile[];
  size: number;
  updatedAt: number;
};

export type ActionResult = { error?: string };
