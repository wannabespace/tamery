---
name: electron-drive
description: Drive isolated desktop (Electron) dev instances over CDP - sign in, click, type, read, answer native dialogs, screenshot app windows. Use when a check needs the app (desktop-only features, native dialogs, file pickers, cross-device sync) or something must run "in Electron".
---

# Driving the desktop app

Drive your own Electron instances over CDP (`agent-browser --cdp <port>`); native macOS UI via `osascript`/System Events.

## Hard rules

- Never touch the user's dev Electron (killing it can take the dev task down).
- Never take a full-screen screenshot: capture over CDP or one window by id.
- Never click a native context menu by coordinates (an offset can hit **Remove**): use the app's code path or ask.
- Back up any user file a flow writes (`~/.ssh/known_hosts`) and restore it.
- Test credentials only (password in a scratch env file); never type the user's secrets.

## Launch an isolated instance

- `scripts/launch.sh <name> <port>` in the background; ready when `curl -s localhost:<port>/json/list` lists the page. Each name is a separate device. Keep its anti-throttling flags, or covered windows stop animating and popovers never open.
- Main and preload do not hot-reload: `NODE_ENV=development npx vite build` in `apps/desktop`, then restart.
- Stop by the user-data-dir pattern and `kill -9` leftover helpers (a survivor holds the port and lock, so the next launch quits silently); then `agent-browser close --all`.

## Drive and inspect

- **Sign In** approves itself when the default browser is signed in to the dev site; else capture `window.open`'s URL and open it in the user's Chrome.
- `snapshot -i` before each step (refs change after renders). Click links: the router bounces a `location.hash` it did not navigate to.
- `eval` imports app modules only by their exact loaded URL (`performance.getEntriesByType('resource')`), else a fresh empty module. Mask secrets before printing.

## Native UI

`scripts/dialog.sh <name> "<button>" [shot.png]` answers a dialog; read its text first (host-key fingerprint). File panels: ⌘⇧G, path, Return twice. `scripts/winshot.swift` lists window ids for `screencapture -x -o -l <id>`.

## Clean up

List what still runs or changed and ask before removing it: instances, data dirs, containers, SSH agent keys, test records, remote roles.
