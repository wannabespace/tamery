---
name: tamery-ui
description: Tamery's UI hard rules and design system. Use whenever building, restyling or reviewing UI in this repo, before the first className.
---

# Tamery UI

Every screen reads like a native macOS app (mobile: iOS). Hard rules are review blockers; read the topic files the task touches:

- [colors.md](colors.md): colors, surfaces, shadows
- [typography.md](typography.md): type scale, weights, radius
- [patterns.md](patterns.md): controls, keyboard, popups, forms, surfaces
- [motion.md](motion.md): any animation
- [gotchas.md](gotchas.md): library traps
- [mobile.md](mobile.md): `apps/mobile`

## Hard rules

0. **Registry first**: `pnpm dlx shadcn@latest search @shadcn -q <term>` (chat: `@ai-elements`) before markup; vendor gaps into `packages/ui`, ours into `components/custom/`. Code via `CodeBlock`.
1. **No theme-pair vars**: call sites each dialing alpha on a token = wrong token.
2. **Type sizes are rem tokens.**
3. **Cursors**: default, links included (app `globals.css`); I-beam and col-resize are the only others.
4. **Systemic fixes go in `packages/ui`.**
5. **Interactive icons**: hover fill + color shift + tooltip.
6. **No `sidebar-*` color tokens.**
7. **`a` is `text-primary` globally**: row-styled `Link`s set `text-foreground`.
8. **`data-mask` on the closest wrapper of every user value**, never on chrome.
9. **Equal heights in a row**: measure `getBoundingClientRect().height` after touching a control.
10. **Refresh lives only in the tab bar** (`TabRefresh`, `disabled` where it cannot apply).
11. **A className on a kit component is a missing prop**: call sites pass `size`/`variant` and own only layout.
12. **Keyboard-complete**: arrows within a surface, Enter descends, each Escape undoes one innermost step toward the Navigator (`stopPropagation` only after consuming one); Tab moves between surfaces. Focus is visible, set on open, returned on close, never trapped.
13. **Holding ⌘ shows each live shortcut on its control** without reflow; a new or changed shortcut updates Settings → Keyboard in the same task.
14. **A nullable-driven popup takes `usePopupValue`**: content reads its `shown`, kept through the fade; actions read the live value. A confirm that removes its opener is `RemoveDialog`.
15. **Minimum UI, full power**: make a control smarter before adding one; never two controls for one job.
