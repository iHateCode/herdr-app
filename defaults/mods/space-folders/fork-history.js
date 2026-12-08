// fork: where you are and where you've been, for the top bar. Pure: no herdr or gpui
// imports, so the tests import it as it is. main.js draws it and feeds it herdr's state.

// Shared keys this file's callers keep (persisted by Herdr, seen by every copy of the mod):
// TRAIL_KEY the back/forward trail, VISITS_KEY when each space was last shown.
export const TRAIL_KEY = "space-folders.trail";
export const VISITS_KEY = "space-folders.visits";

// The first name of a commander tab, "hal-cmdr-opus-x" is "hal"; null for any other name.
export const commander = (name) => /^([a-z]+)-cmdr-/.exec(name ?? "")?.[1] ?? null;

// A tab's job without the name, role and model the badge already shows:
// "mona-cmdr-opus-pin-truncate" is "pin-truncate". Other names stay whole.
export const job = (name) => /^[a-z]+-(?:cmdr|dev|archy|vault|cursor|opencode|merger)-[a-z0-9.]+-(.+)$/.exec(name ?? "")?.[1] ?? name;

// Where you are: the shown space and tab, from focused() and spaces(). `who` is the
// shown tab's commander, else the space's first commander. Null before anything shows.
export function here(f, all) {
  const space = f ? all.find((s) => s.id === f.space) : all.find((s) => s.active);
  if (!space) return null;
  const tabs = space.tabs ?? [];
  const tab = tabs.find((c) => c.id === f?.tab) ?? tabs.find((c) => c.active);
  const lead = tabs.map((c) => commander(c.name)).find(Boolean) ?? null;
  return { id: space.id, space: space.name, tab: tab?.name ?? null, who: commander(tab?.name) ?? lead };
}

// Back and forward through the spaces you've been in, as a browser does with pages:
// { list: [space ids, oldest first], i: where you are in it, going: { id, i } while a
// back or forward is on its way, else null }. Moving any other way drops what was ahead.
export const TRAIL = 50;
export const emptyTrail = () => ({ list: [], i: -1, going: null });

// A stored trail, or an empty one; a step left over from before a restart is dropped.
export function loadTrail(stored) {
  if (!Array.isArray(stored?.list) || !Number.isInteger(stored?.i)) return emptyTrail();
  return { list: stored.list.slice(-TRAIL), i: Math.min(stored.i, stored.list.length - 1), going: null };
}

export function push(trail, id) {
  if (trail.list[trail.i] === id) return { ...trail, going: null };
  const list = [...trail.list.slice(0, trail.i + 1), id].slice(-TRAIL);
  return { list, i: list.length - 1, going: null };
}

// The next place in that direction (-1 back, 1 forward) whose space still exists,
// as { id, i }, or null.
export function step(trail, dir, live) {
  for (let j = trail.i + dir; j >= 0 && j < trail.list.length; j += dir)
    if (live.has(trail.list[j])) return { id: trail.list[j], i: j };
  return null;
}

// The trail once `id` shows: a back or forward lands where it aimed; any other move
// starts a new branch. The same trail (===) when nothing changes. A render can still
// show the old place after a back or forward was asked for (space.select is queued, and
// setShared re-renders at once), so that keeps the step on its way instead of pushing.
export function visit(trail, id) {
  if (!id) return trail;
  if (trail.going?.id === id) return { ...trail, i: trail.going.i, going: null };
  if (trail.list[trail.i] === id) return trail;
  return push(trail, id);
}

// Every space, the one shown most recently first; spaces never shown follow, A to Z.
export function recent(all, seen) {
  return [...all].sort((a, b) => (seen[b.id] ?? 0) - (seen[a.id] ?? 0)
    || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()));
}

// "now", "5m", "2h", "3d" since a visit; "" for none.
export function ago(ms, now = Date.now()) {
  if (!ms) return "";
  const m = Math.floor((now - ms) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The spaces part's one command loop (one listener per mod copy: send_command reaches
// every shown copy, so only the spaces part listens). `next` is herdr's nextCommand;
// "space-folders.back" and plain "back" are the same command. `handlers` maps a command
// to what it does. After each one, while `busy()` (a back or forward not yet landed),
// it waits in 20 ms steps, at most 1 s, so quick presses queue and each steps once
// from where the last landed. `stop()` ends the loop (tests only).
export async function commandLoop(next, handlers, { sleep, busy = () => false, notify = () => {}, stop = () => false }) {
  while (!stop()) {
    const c = String(await next()).split(".").pop();
    if (Object.hasOwn(handlers, c)) await handlers[c]();
    notify();
    for (let waited = 0; busy() && waited < 1000; waited += 20) await sleep(20);
  }
}
