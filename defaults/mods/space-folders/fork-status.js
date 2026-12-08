// Fork: the status, commander and row-shape rules the fork adds to the spaces list and the
// agents list. Pure: no "herdr" or "gpui" imports, so `bun test` loads this file directly.
// spaces.js and agents.js call into it at lines marked "fork:".

// What a space's mark follows on Herdr builds that pin a home tab (the app fork's tab.pin):
// with one, "blocked" if any tab in the space is blocked, else the home tab's status (null when
// that tab is gone); without one, the whole space's.
export function spaceStatus(w) {
  if (!w.home) return w.status;
  const tabs = w.tabs ?? [];
  if (tabs.some((c) => c.status === "blocked")) return "blocked";
  return tabs.find((c) => c.id === w.home)?.status ?? null;
}

// The status a space's row shows in its own status slot, or null for none. With a home tab, the
// home tab's (spaceStatus). Without one, as upstream: the one agent's tab when there is exactly
// one; from `from` agents up the row has a chevron instead.
export function rowStatus(w, tabs, from = 2) {
  if (w.home) return spaceStatus(w);
  return tabs.length > 0 && tabs.length < from ? tabs[0].status : null;
}

// The statuses a folded folder shows for one of its spaces: the home-tab status alone for a
// space with a home tab, else every agent tab's.
export function markStatuses(w, tabs) {
  if (!w.home) return tabs.map((c) => c.status);
  const s = spaceStatus(w);
  return s ? [s] : [];
}

// An agent that says "working" but only waits on background work ("1 shell still running"), or
// says nothing at all while a background record still works. A report that can't be read counts
// as real work.
export function waiting(status, report, records) {
  if (status !== "working") return false;
  const msg = typeof report?.msg === "string" ? report.msg.trim() : "";
  if (/\bstill running$/.test(msg)) return true;
  return !msg && Object.values(records && typeof records === "object" ? records : {}).some((r) => r?.state === "working");
}

// The addresses of the agents that only wait, from agents() and terminals().
export function waitingSet(agentList, terminalList) {
  const found = new Map(terminalList.map((x) => [x.address, x]));
  return new Set(agentList.filter((a) => waiting(a.status, found.get(a.address)?.report, found.get(a.address)?.records)).map((a) => a.address));
}

// An agent as the lists draw it: one that only waits is idle, so it doesn't spin.
export const calmAgent = (a, waits) => (waits.has(a.address) ? { ...a, status: "idle" } : a);

// A space as the sidebar rolls it up: a tab or space whose "working" agents all wait is idle,
// not working. `waits` holds the waiting agents' addresses.
export function calmed(w, list, waits) {
  if (!waits.size) return w;
  const left = (key, id) => list.some((a) => a[key] === id && a.status === "working" && !waits.has(a.address));
  const tabs = (w.tabs ?? []).map((c) => (c.status === "working" && !left("tab", c.id) ? { ...c, status: "idle" } : c));
  const status = w.status === "working" && !left("space", w.id) ? "idle" : w.status;
  return { ...w, status, tabs };
}

// The first names of the commanders working in a space: a tab named like "mona-cmdr-opus-…"
// (in the Mac app a tab carries its agent's name). Minions ("-dev-", "-archy-" …) don't count.
export function commanders(w) {
  return [...new Set((w.tabs ?? []).map((c) => /^([a-z]+)-cmdr-/.exec(c.name ?? "")?.[1]).filter(Boolean))];
}

// The text on a space's tile in letter mode: its first commander, "-" when it has none, so the
// tile never reads as a name.
export const badgeText = (w) => commanders(w)[0] ?? "-";

// The commanders a space's grey second line starts with: the ones the tile doesn't show.
export const lineCommanders = (w, letters) => (letters ? commanders(w).slice(1) : commanders(w));

// A space row's height: a worktree keeps one short line; a row with a second line is taller.
export const rowHeight = (row, { tree, two }) => (tree ? row - 2 : two ? row + 15 : row);

// Time since something changed, as the agents list writes it: "<1m", "5m", "2h", "3d"; null when
// unknown.
export function age(since, now) {
  if (typeof since !== "number") return null;
  const m = Math.floor(Math.max(0, now - since) / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}
