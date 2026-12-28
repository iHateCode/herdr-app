# Herdr

> **This is an unofficial fork.** [Download this version](https://github.com/iHateCode/herdr-app/releases/latest) for Apple Silicon Macs, or see [what it adds](#fork-additions). The install commands below get the official app, not this one.

Herdr is a desktop app for terminals and coding agents. Keep work in spaces, see which agents need you, and leave terminals running when you close the window.

## Install

### Linux and macOS

```sh
curl -fsSL https://releases.herdr.dev/app/install.sh | sh
```

Linux needs a desktop session and a working Vulkan driver. macOS builds are available for Apple Silicon; Intel Mac users can [build from source](#build-from-source). Linux builds are x86-64 and ARM64.

The installer adds Herdr to your apps and puts the command in `~/.local/bin`.
Add that folder to your PATH if the installer asks.
On macOS the app lives in `~/Applications/Herdr.app`.
For drag-and-drop installation on Apple Silicon, download [Herdr.dmg](https://releases.herdr.dev/app/Herdr.dmg) and drag Herdr to Applications.

On macOS (Apple Silicon), you can also install with [Homebrew](https://brew.sh/):

```sh
brew install --cask herdr-app
```

### Windows

Run in PowerShell on x64 Windows with curl and tar installed (Windows 10 1803 or newer):

```powershell
irm https://releases.herdr.dev/app/install.ps1 | iex
```

Herdr appears in the Start menu. The installer adds `%LOCALAPPDATA%\Programs\herdr-app` to your user PATH. Open a new terminal to pick it up.

The shell and PowerShell installers download and run code. Read the [shell installer](distribution/install.sh) or [PowerShell installer](distribution/install.ps1) first if you prefer.
They also install [herdr-core](https://github.com/herdrdev/herdr-core) if it is missing.
The app can help install or update a core it cannot use.

On Windows, uninstall Herdr from **Settings → Apps → Installed apps**.
Your settings, mods, and herdr-core are kept (to remove herdr-core too, close your terminals and delete `%LOCALAPPDATA%\Programs\herdr-core`).

## Find your work

A **space** holds work on one machine, usually in one repo. Each space has **tabs**. Split a tab into **panes** to put terminals or mod panels beside each other.

An unnamed space follows its first terminal's folder. Name a space or tab when you want a label that stays.
New tabs start in the focused terminal's folder.

The agents sidebar brings agents from your spaces into one list, including workers started by another agent.
Agents that report status show as:

- **Working:** still busy.
- **Blocked:** waiting for you.
- **Done:** finished while you were looking elsewhere.
- **Idle:** not working, or a finished agent you have looked at.

Click an agent to see it. A worker without a pane opens in **peek**, over your tab. Keep it as a tab if you want it beside your other work.
Ctrl-click a live terminal address in terminal text to peek at it; use Cmd-click on macOS.
An address such as `t7` means a terminal on the same machine as the terminal showing it. `vps/t7` names one on another machine.

The window arranges terminals. The core runs them.
Closing the window leaves them running; closing a pane or tab ends its terminals.
After a reboot or core crash, kept panes come back in their last folders.
A program that tells the terminal how to resume it ([OSC 7577](https://www.superlogical.com/rex/docs/build/program-resume), pi does) starts again there; other panes get a fresh shell.

## Work on another machine

Add an SSH machine from Settings → Machines or the sidebar's Add machine action.
Pick a host from your SSH config or type how SSH reaches it.
Spaces on that machine run their terminals there, not on your computer.

Each machine keeps its spaces, tabs and splits in its core. Connected screens share that structure and the live terminals, but keep their own focus and zoom.
Remote work keeps running when your local window closes or your laptop sleeps, as long as the remote machine and core stay up.

## Make it yours

Open the command palette to find an action by name, or open Settings to change fonts, colors, sounds and other preferences.
Settings > Look also adjusts terminal line height, cell width and scroll speed. All default to 100%; layouts can override them with `terminal_line_height` (0.8–2), `terminal_cell_width` (0.8–2) and `terminal_scroll_speed` (0.1–5).
The built-in layouts include Herdr, Terminals and Herdr 98.
A **layout** arranges the window. **Mods** are small JavaScript programs that draw its panels, menus and dialogs.

Duplicate a shipped layout or mod before changing its structure or code. Your copies stay yours; Herdr updates the shipped ones on start.
Save a personal layout, mod or key file and the window reloads it.
A broken edit keeps the last good version and reports the error.

Ctrl+Shift+P shows every command and its key (Cmd+Shift+P on macOS). Change any key in `keys.json`; see [the keys section](defaults/AGENTS.md#keys-keysjson) of the mod guide for the format, including JSON objects for named, typed command arguments.

On macOS, Cmd+A selects the terminal's whole screen and scrollback, ready for Cmd+C.
In vim and other alternate-screen apps, it selects only that screen.
Linux and Windows keep Ctrl+A for the shell; bind `terminal.select_all` in `keys.json` if desired.

[Layouts and mods](docs/mods.md) · [Commands](docs/commands.md)

## Updates and privacy

Settings → Updates lets you choose Automatic, Notify only, or Off. Automatic checks hourly, downloads updates, and applies them on quit or restart. Notify only checks hourly and lets you choose when to download and restart. Off checks only when you click Check now. Your terminals keep running through an update.
Package managers can set `HERDR_APP_NO_UPDATE=1` to disable in-app updates.
On macOS, Finder and Dock launches don’t inherit shell environment variables. Set `"updates": "off"` in `settings.json` to turn off automatic updates for GUI installs, including Homebrew casks.
What's New opens after select updates and is available from the command palette.
Builds from source do not update themselves.

Usage telemetry is on by default in releases. Turn it off in Settings → Privacy.
Mods are trusted code, not sandboxed extensions. Read [security and privacy](docs/security.md) before installing someone else's mod.

## For agents

```sh
herdr-app --skill
```

This prints the agent guide for driving the window. The herdr-core skill points agents here.
Use herdr-core for running and coordinating programs; use the app to change what you see.

```sh
herdr-app ls
herdr-app status
herdr-app commands
```

The first two inspect the open window. The command list also works without one.
See the [command reference](docs/commands.md) for arguments.

## Build from source

For bugs, mod API requests and code contributions, see [Contributing](CONTRIBUTING.md).

Clone this repo with its submodules. Use Rust 1.95.0 and Zig 0.16.0, the versions used in [CI](.github/workflows/ci.yml).
Linux needs the development packages listed in that workflow.

```sh
git clone --recurse-submodules https://github.com/herdrdev/herdr-app.git
cd herdr-app
just build
just test
just install
```

Install [just](https://github.com/casey/just) to use these recipes.
The platform installer builds a release and adds the app to your desktop.
On Linux it links to this checkout, so keep the checkout in place.
Quit and reopen Herdr to use the new build.

Documentation checks also need [Bun](https://bun.sh): `just docs-check` checks generated pages and CLI examples; `just docs-generate` refreshes the reference pages.

To compare drawing changes on Windows, Linux or macOS, run the same fixed workloads against each build:

```sh
python scripts/bench.py --bin <app executable> --set spinners --seconds 20
```

The runner requires `hc` on PATH and uses the Python executable running the script. It prints a unique artifact folder with the run settings, counters and results, then stops its private app, terminals and core. Every set uses Python fixture programs; the default set’s TUI workload replaces historical `btop` measurements. `--only spinners` measures just the quiet native spinner scenario. `--set titles` runs eight agents whose titles spin after a prefix (`π ⠹ task`) on the main layout. Keep the window visible and the display awake, and compare the same window activity and display settings; inactive windows may draw at a lower rate. Windows records visibility, foreground activity and display Hz at each measurement boundary; other platforms mark these observations unavailable. Visibility does not establish occlusion. Draws are window render calls. Render-to-paint elapsed time stops before scene finalization, backend drawing, uploads and presentation; it is separate from OS process CPU time. Neither measures physical presentation or the FPS HUD’s derived MAX FPS.

`python scripts/bench_compare.py ghostty --root <artifact folder>` reuses a run’s fake agent for the macOS comparison. Benchmark checks: `python -m unittest discover -s scripts -p test_bench.py`.

## Fork additions

This is a long-lived fork of [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app), synced from upstream often. Everything above is upstream's; this section lists what the fork adds. The full details for agents are in the "Fork additions" section at the end of `defaults/AGENTS.md`, and the rules for working on the fork are in `CONTRIBUTING.md` under "This fork".

- **A home tab per space.** Right-click a tab and choose **Pin as home tab** (or run `tab.pin`). Showing that space then always brings you to its home tab. The pin follows the tab if the tab moves to another space.
- **The space dot follows the home tab.** A space's dot in the sidebar shows its home tab's status, so one long-running commander tab decides it. A blocked agent anywhere in the space still lights the dot.
- **Sounds for some agents only.** `sounds.only` in `settings.json` limits attention sounds to agents whose name contains that text, for example `{ "sounds": { "enabled": true, "only": "-cmdr-" } }`.
- **No self-update.** A build made with `HERDR_APP_NO_SELF_UPDATE` set never replaces itself with upstream's release, so an update can't wipe out the fork's changes. The core (`hc`) still updates.
- **An unsigned Mac build workflow.** `.github/workflows/fork-mac-build.yml` builds an unsigned Mac app on demand, with self-update off. It is run by hand; it does not run on every push.
- **Mouse side buttons move through spaces.** The back and forward buttons on the mouse step through the spaces you've visited, anywhere in the window, over a terminal too. They drive the back and forward arrows in the top bar of the `space-folders` mod, which ships with the app.
- **The sidebar add-ons ship built in.** The `space-folders` mod from [iHateCode/herdr-space-folders](https://github.com/iHateCode/herdr-space-folders) (folders, two-line space rows, commander badges, a repo folder per space, and a top bar with back, forward and recent spaces) is bundled, with a `main-folders` layout that uses it and its `layout:main-folders` keys. A fresh install starts on `main-folders`; `main` is upstream's, unchanged. The old `space-header` mod is now part of `space-folders` and no longer ships; on a Mac that kept a `.dev` copy of it, move `~/.config/herdr-app/mods/space-header` out of `mods/` by hand. To run your own copy of a bundled mod, put an empty `.dev` file in its folder under `~/.config/herdr-app/mods`: the app then leaves that folder alone at launch instead of moving it to `<name>-edited`. herdr-space-folders' `scripts/install-mods.sh` writes it for you. To ship a newer version, run `scripts/sync-bundled-mods.sh <herdr-space-folders checkout>`, commit, and build.
- **Closing a space's last tab keeps the space.** A fresh terminal opens in the same folder, in place of the old tab, with no question asked. To close the space itself, use **Close** in the space's menu or `space.close`.
