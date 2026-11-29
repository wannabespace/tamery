---
name: electron-drive
description: Drive the desktop (Electron) dev app from an agent - launch isolated instances that act as separate devices, sign them in, click, type and read them over CDP, answer native dialogs, screenshot app windows only, and inspect live app state. Use when a check needs the desktop app (desktop-only features, native dialogs, file pickers, cross-device sync) or when asked to run, test or screenshot something "in Electron".
---

# Driving the desktop app

Drive your own Electron instances over CDP (`agent-browser --cdp <port>`); native macOS UI via `osascript`/System Events.

## Hard rules

- Never touch the user's dev Electron (killing it can take the dev task down).
- Never take a full-screen screenshot: capture over CDP or one window by id.
- Never click a native context menu by coordinates: an offset can hit **Remove**. Use the app's code path or ask the user.
- Back up any user file a flow writes (`~/.ssh/known_hosts`) and restore it.
- Test credentials only (a session role or SSH user, password in a scratch env file); never type the user's secrets.

## Launch an isolated instance

- `scripts/launch.sh <name> <port>` in the background (`WEB_URL` overrides the renderer URL); ready when `curl -s localhost:<port>/json/list` lists the page. Each name is a separate device for sync tests.
- Keep its anti-throttling flags: without them a covered window stops animating and selects and popovers never open.
- Main and preload do not hot-reload: `NODE_ENV=development npx vite build` in `apps/desktop`, then restart. A half-applied renderer reload ("x is not a function"): reload the page.
- Stop by the user-data-dir pattern, `kill -9` leftover helpers (a survivor holds the port and lock, so the next launch quits silently); in zsh `kill ${=pids}`. Then `agent-browser close --all`, or sessions report "tab is not responding".

## Sign in

**Sign In** approves itself when the default browser is signed in to the dev site; otherwise override `window.open` to capture the URL and open it in the user's Chrome.

## Drive the page

- `snapshot -i` before each step (refs change after renders), then `click`, `fill`, `press`, `eval`, `screenshot`.
- A select's scroll arrow can cover its last option: click the `[role=option]` from `eval`.
- Click links; the router bounces a `location.hash` it did not navigate to.

## Inspect live state

`eval` can `import()` app modules only by the exact loaded URL (hot-reload timestamp included), or it gets an empty fresh module: find it in `performance.getEntriesByType('resource')`. Mask secrets before printing.

## Native UI

`scripts/dialog.sh <name> "<button>" [shot.png]` answers a dialog; read its text first (host-key fingerprint). File panels: frontmost, ⌘⇧G, path, Return twice. `scripts/winshot.swift` lists window ids for `screencapture -x -o -l <id>`.

## Hand results to the user

A few screenshots at a time, each captioned with what it proves.

## Clean up

List what still runs or changed and ask before removing it: instances, data dirs, containers, SSH agent keys, test records, remote roles, tables or exposure, restored files.
