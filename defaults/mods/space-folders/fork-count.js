// Fork: how many spaces a folded folder holds, shown after its name. Pure: no herdr imports, so
// tests import it directly.

// The count text for a folder's header: the number of spaces in it while it is folded, else
// null. A worktree row (`tree`) is part of its checkout's space, so it does not count.
export function foldedCount(folded, rows) {
  if (!folded) return null;
  const n = (rows ?? []).filter((r) => !r.tree).length;
  return n > 0 ? String(n) : null;
}
