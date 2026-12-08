// Fork: a space's repo folder, set by hand (Set repo folder). Pure: no herdr imports, so tests
// import it directly. It lives in the folders file as `repo: { spaceId: folder }`.

// A folders file's content as the mod keeps it. `repo` must survive every read and save: a copy
// of the file that drops it deletes the person's saved repo choices.
export function normalize(d) {
  const o = d && typeof d === "object" ? d : {};
  return { list: o.list ?? [], of: o.of ?? {}, repo: o.repo ?? {}, at: o.at ?? 0 };
}

// The repo folder set for a space (local id) in a folders record, or null.
export const repoOf = (f, id) => f?.repo?.[id] || null;

// A folders record with a space's repo folder set (a path) or cleared (null).
export function withRepo(f, id, folder) {
  const repo = { ...(f?.repo ?? {}) };
  if (folder) repo[id] = folder;
  else delete repo[id];
  return { ...f, repo };
}
