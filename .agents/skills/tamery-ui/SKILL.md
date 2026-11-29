---
name: tamery-ui
description: Tamery's UI design system and hard rules — native macOS look, three-level color system, typography tokens, motion recipes, and the kit's known gotchas. Use whenever building, restyling, or reviewing any UI in this repo (components, pages, popovers, menus, animations), before writing the first className.
---

# Tamery UI

Every screen reads like a native macOS app. Hard rules are review blockers. Read the topic files the task touches; record new decisions in the matching one:

- [colors.md](colors.md): colors, surfaces, shadows, cell highlights
- [typography.md](typography.md): fonts, type scale, density, radius
- [patterns.md](patterns.md): chrome, controls, keyboard, popups, alerts, forms, panes, per-surface decisions
- [motion.md](motion.md): any animation
- [gotchas.md](gotchas.md): library traps; before debugging kit components

## Hard rules

0. **Registry first**: `pnpm dlx shadcn@latest search @shadcn -q <term>` (chat: `@ai-elements`) before markup; vendor what is missing into `packages/ui`, our own components in `components/custom/`. A `div` stack re-implementing a registry component is a review blocker, including "just this once". Prose via `Response`, code via `CodeBlock`.
1. **No `dark:`** or theme-pair vars. Call sites each dialing alpha on one token = wrong token.
2. **No pixel font sizes**; add a rem token in `@theme`.
3. **No `cursor-pointer`**: `cursor-default` on link-based controls, I-beam and col-resize the only other cursors; docs-site links excepted.
4. **Systemic fixes go in `packages/ui`**; sizes via `size` props.
5. **Interactive icons**: hover fill + color shift + tooltip.
6. **No `sidebar-*` color tokens.**
7. **`a` is `text-primary` globally**: row-styled `Link`s set `text-foreground`.
8. **`data-mask` on the closest wrapper of every user value**, never on chrome.
9. **Equal heights in a row**: after touching a control, measure `getBoundingClientRect().height` in the browser.
10. **Refresh lives only in the tab bar** (`TabRefresh`), `disabled` where a tab cannot refresh.
11. **A className on a kit component is a missing prop**: call sites pass `size`/`variant` and own only layout.
12. **Keyboard-complete**: arrows within a surface, Enter descends, each Escape undoes one innermost step toward the Navigator (`stopPropagation` only after consuming one). Tab moves between surfaces, whose insides are `tabIndex={-1}`; arrows stop at edges. Focus is visible, set on open (`initialFocus`), returned on close, never trapped. Binding: [architecture.md](../../rules/architecture.md) → Reach for the library before writing machinery.
13. **Holding ⌘ shows each live shortcut on its control** (`ShortcutKbd`) without reflow; Settings → Keyboard lists them all, so a new or changed shortcut updates its row in the same task.
14. **Nullable-driven popups close with their fade**: render from a copy of the last non-null value, cleared in `onOpenChangeComplete(false)`. `open`, closing and actions read the live `item`; what the user sees reads the copy.
15. **Minimum UI, full power**: make a control smarter before adding one; never two controls for one job.
