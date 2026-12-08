import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, closeOverlay, focused, keys, layout, nextCommand, openOverlay, panes, props, run, setShared, shared, spaces, theme, updates, window } from "herdr";
import { AgentList, groupedBySpace } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList } from "./spaces.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";
import { FolderMenu, FolderEdit } from "./folder-views.js";
import { folders, folderOf, newFolder, newSpaceIn, agentShown, filterMachine, refreshFolders, pickRepoFolder, FILLS } from "./folders.js";
import { DEFAULT_COLOR, markFill } from "./spaces.js";
// fork: the top bar's back/forward and recent spaces.
import { TRAIL_KEY, VISITS_KEY, commandLoop, here, job, loadTrail, recent, ago, commander, step, visit } from "./fork-history.js";
import { MachineFilter, cycleFilter, filterName, openMachineFilter } from "./machine-filter.js";

// fork: the trail as stored, with a step on its way kept (loadTrail drops that).
const trailNow = () => { const t = shared(TRAIL_KEY); return Array.isArray(t?.list) ? t : loadTrail(t); };
const liveIds = () => new Set(spaces().map((s) => s.id));

// fork: back (-1) or forward (1) through the spaces you've been in. The spaces part's
// render lands it (recordVisit), so the command loop can wait for that.
function goTrail(dir) {
  const trail = trailNow(), to = step(trail, dir, liveIds());
  if (!to) return;
  setShared(TRAIL_KEY, { ...trail, going: to });
  run("space.select", { id: to.id });
}

// fork: stamps the shown space when it changes, for the trail and the recent list.
function recordVisit(id) {
  const trail = trailNow(), next = visit(trail, id);
  if (next === trail) return;
  setShared(TRAIL_KEY, next);
  setShared(VISITS_KEY, { ...(shared(VISITS_KEY) ?? {}), [id]: Date.now() });
}

// fork: the space's badge as the list draws it: its folder's color, else its own, with
// the commander's first name, or "-".
function badge(t, id, who) {
  const fill = (shared(FILLS) ?? {})[id] ?? markFill(t, (shared("space.colors") ?? {})[id] ?? DEFAULT_COLOR);
  return h_flex().w(32).h(18).flex_none().rounded(5).bg(fill).items_center().justify_center()
    .text_size(10.5).font_bold().text_color("#ffffff").child(who ?? "-");
}

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    // As an overlay of the list: a folder's menu, or the dialog editing one.
    if (options?.folderMenu) { this.menu = new FolderMenu(options, cx); return; }
    if (options?.edit) { this.menu = new FolderEdit(options, cx); return; }
    if (options?.filterMenu) { this.menu = new MachineFilter(options, cx); return; }
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    if (options?.history) { this.history = true; this.historyScroll = ScrollHandle.new(); return; } // fork: recent spaces
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
      // "space-folders.next" and ".prev" in keys.json: the next space down the list as it shows,
      // where Herdr's own space.next goes by its own order, which folders don't change.
      // fork: the one loop also takes "back" and "forward" (the app's mouse side buttons),
      // "reload" (a script changed the folders file) and "pick" (Set repo folder…).
      if (persist) {
        setShared(TRAIL_KEY, loadTrail(shared(TRAIL_KEY)));
        cx.spawn((cx) => commandLoop(nextCommand, {
          next: () => this.spaces.step(1),
          prev: () => this.spaces.step(-1),
          machines: () => cycleFilter(this.spaces.machines.map(m => m.name)),
          back: () => goTrail(-1),
          forward: () => goTrail(1),
          reload: () => refreshFolders([null, ...this.spaces.machines.filter((m) => m.state === "connected").map((m) => m.name)]).catch(() => null),
          pick: () => pickRepoFolder(),
        }, { sleep: (ms) => cx.sleep(ms), busy: () => Boolean(shared(TRAIL_KEY)?.going), notify: () => cx.notify() }));
      }
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
    }
  }

  button(t, id, glyph, label, action) {
    return h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    return h_flex().id("sheet-search").h(28).flex_1().min_w(0).items_center().px(9).gap(8).rounded(7)
      .bg(t.hover).text_color(t.dim).hover(s => s.bg(t.selected).text_color(t.foreground)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child("Search or run"))
      .when(Boolean(hint) && width >= 210, el => el.child(div().flex_none().text_size(11).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    // fork: back, where you are, forward in the middle; without the window buttons a search
    // button takes the search field's place.
    if (hasLights) return h_flex().size_full().pt(11).pl(76).pr(8).gap(2).items_center().child(this.where(t)).child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(2).items_center().child(this.where(t))
      .child(this.button(t, "sheet-search", "search", "Search or run", () => run("app.palette"))).child(toggle);
  }

  // fork: a back (-1) or forward (1) arrow, faint when there's nowhere to go.
  nav(t, dir, trail, live) {
    const can = Boolean(step(trail, dir, live));
    return h_flex().id(dir < 0 ? "fork-back" : "fork-forward").w(22).h(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(can ? t.muted : t.dim).opacity(can ? 1 : 0.45).tooltip(dir < 0 ? "Back" : "Forward")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .when(can, el => el.cursor_pointer().hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(() => goTrail(dir)))
      .child(icon(dir < 0 ? "chevron-left" : "chevron-right", 14));
  }

  // fork: the shown space's badge, name and tab job between the arrows; a click opens the
  // recent spaces.
  where(t) {
    const at = here(focused(), spaces()), trail = trailNow(), live = liveIds();
    return h_flex().flex_1().min_w(0).justify_center().items_center().gap(2)
      .child(this.nav(t, -1, trail, live))
      .child(h_flex().id("fork-where").min_w(0).px(6).py(1).gap(8).rounded(7).items_center().cursor_pointer()
        .hover(s => s.bg(t.hover)).when(Boolean(at?.tab), el => el.tooltip(at.tab))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => this.openHistory())
        .when(Boolean(at), el => el.child(badge(t, at.id, at.who)))
        .child(v_flex().min_w(0)
          .child(div().min_w(0).truncate().text_size(13).line_height("16px").font_semibold().text_color(t.foreground).child(at?.space ?? "Herdr"))
          .when(Boolean(at?.tab), el => el.child(div().min_w(0).truncate().text_size(11).line_height("14px").text_color(t.dim).child(job(at.tab))))))
      .child(this.nav(t, 1, trail, live));
  }

  openHistory() {
    const n = spaces().length;
    openOverlay({ mod: "space-folders", kind: "popup", width: 320, height: Math.min(Math.max(n, 1), 12) * 31 + 12, props: { history: true } });
  }

  // fork: the drop-down: every space, the one shown most recently first, with how long ago.
  historyList(t) {
    const seen = shared(VISITS_KEY) ?? {}, now = focused()?.space, overlay = props()?.overlay;
    const rows = recent(spaces(), seen).map((s) => h_flex().id(`fork-visit-${s.id}`).h(30).px(8).gap(8).flex_none()
      .items_center().rounded(6).cursor_pointer().when(s.id === now, el => el.bg(t.selected)).hover(st => st.bg(t.hover))
      .on_click(() => { closeOverlay(overlay); run("space.select", { id: s.id }); })
      .child(badge(t, s.id, (s.tabs ?? []).map((c) => commander(c.name)).find(Boolean) ?? null))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(t.foreground).child(s.name ?? ""))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(s.id === now ? "here" : ago(seen[s.id]))));
    return v_flex().id("fork-visits").size_full().p(5).gap(1).bg(t.popover).overflow_y_scroll().track_scroll(this.historyScroll).children(rows);
  }

  // "Spaces", and with the machine filter on, which machine it shows.
  spacesTitle(t) {
    const shown = filterName();
    return h_flex().gap(6).items_center().child("Spaces")
      .when(Boolean(shown), el => el.child(div().min_w(0).max_w(130).truncate().text_color(t.accent).child(shown)));
  }

  // The machine filter's button: a server, in the accent color while it filters.
  filterButton(t) {
    const shown = filterName();
    return this.button(t, "sheet-machine-filter", "server", shown ? `Showing ${shown}` : "Show one machine", openMachineFilter)
      .when(Boolean(shown), el => el.text_color(t.accent));
  }

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  agentsTitle(t) {
    const list = agents().filter(agentShown);
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(11.5).font_medium().text_color(t.dim).child(title);
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "sheet-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(updates().app.ready), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));

    // A hairline like the one over Agents: a long list ends here instead of running into the footer.
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(t.border)
      .child(h_flex().id("sheet-machines").h(28).min_w(0).px(8).gap(9).items_center().rounded(7)
        .text_size(12.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_click(openMachines)
        .child(icon(machine ? "server" : "monitor", 15))
        .child(div().min_w(0).truncate().child(label)).child(icon("chevron-down", 13)))
      .child(settings);
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    const s = this.spaces;
    if (s.pressed === null && !s.moving) return;
    s.pressed = s.over = s.overFolder = s.moving = s.overMove = null;
    cx.notify();
  }

  // While a space in a folder is dragged, a place to drop it out of the folder.
  dropOut(t) {
    const s = this.spaces, dragged = s.pressed !== null ? spaces().find(w => w.id === s.pressed) : null;
    if (!dragged || !folderOf(dragged, folders(dragged.machine ?? null), panes())) return null;
    const on = s.overFolder === "out";
    return div().id("folder-out").mt(6).mb(8).h(34).flex_none().flex().items_center().justify_center()
      .rounded(7).border_1().border_dashed().border_color(on ? t.accent : t.border)
      .text_size(12).text_color(on ? t.foreground : t.dim)
      .on_mouse_move((_e, cx) => { if (s.overFolder !== "out") { s.overFolder = "out"; s.over = null; cx.notify(); } })
      .child("Drop here to take it out of its folder");
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const active = allSpaces.find(s => s.active)?.id;
    if (!checking()) recordVisit(here(focused(), allSpaces)?.id); // fork: the top bar's trail
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : this.spacesTitle(t)).mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(h_flex().gap(2).items_center()
          .when(!narrow, el => el.child(this.filterButton(t)))
          // Filtered to a machine, a new folder and a new space go there: its header, with its own
          // buttons, isn't shown.
          .when(!narrow, el => el.child(this.button(t, "sheet-new-folder", "folder-plus", "New folder", () => newFolder(filterMachine() ?? null))))
          .child(this.button(t, "sheet-new-space", "plus", "New space", () => newSpaceIn(filterMachine(), null)))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        // Released anywhere in the list but on a space or a folder: out of its folder.
        .on_mouse_up("left", (_e, cx) => {
          if (this.spaces.pressed !== null) this.spaces.drop(this.spaces.pressed, null);
          this.cancelSpaceDrag(cx);
        })
        .children(spaceRows)
        .when(!narrow, el => { const out = this.dropOut(t); return out ? el.child(out) : el; }));
  }

  agentList(t, narrow) {
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    return v_flex().size_full().min_h(0).text_size(13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(sort)))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render() {
    const t = theme();
    if (this.menu) return this.menu.render(t);
    if (this.history) return this.historyList(t); // fork: recent spaces
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") rememberWidth(root, node);
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow) : div().size_full();
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
