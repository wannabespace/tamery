# Colors & surfaces

## Three darkness levels

1 canvas `bg-body` (app, tab strip, bare sidebar) · 2 surface `bg-background`/`bg-card` (panes, grouped lists, active tab) · 3 elevated `bg-input`/`bg-popover` (controls, menus).

- Level-2/3 boxes: `rounded-xl` + `ring ring-foreground/4`, never `border` (takes layout) or `ring-1`.
- Popups are opaque ([gotchas.md](gotchas.md)); dark `--popover` sits between the pane and `--input`.
- A card on a level-2 pane is level 3 (`--card` equals `--background`).
- A grid's sticky header and pinned cells paint `bg-grid-surface`; a non-pane host sets `--grid-surface`.

## Shadows

Only the `--shadow-*` scale, tuned in globals, never re-darkened at a call site. Menu-like popups `shadow-xl`.

## Accent and tints

- Filled buttons hover opaque: `color-mix` with `--foreground`, never alpha.
- Rows and controls hover `bg-accent`, never a tint or call-site colour; retune `--accent` per level in globals, with `--secondary` (visible on hovered rows). Keyboard cursors and dense full-bleed lists use `bg-foreground/10`.
- Rows on the translucent canvas hover `bg-foreground/5` and latch `/10` (`ghost-faint`); controls there keep solid fills.
- Controls inside an accent-hovering row are `ghost-faint`(`-muted`), ghost controls on tinted surfaces `ghost-tint`(`-muted`).
- `--muted` is static fills only, never hover or code blocks.
- Toggles latch via `aria-pressed`, never a className.
- Kit variants used as links carry `[a]:text-foreground`, or they render blue.
- Selected rows are never `bg-primary`: sidebar menus weight 550 over `bg-foreground/5`, other lists `bg-foreground/10`. List rows draw no focus ring.
- In a sidebar menu `text-primary/75` marks tables only.
- Hairlines go `/4` → `/12` on hover and while open; static surfaces stay `/4`; checkboxes `/20` → `/35`.

## Status surfaces

- `border-<token>/25 bg-<token>/10`; a global banner's text stays `foreground` (type tokens miss 4.5:1).
- An invalid field: `text-destructive` message + `aria-invalid` ring; the label stays `foreground`.

## Cell highlights

Grid cursor, draft, error and selection share one square in-cell overlay, strokes `inset-ring`. A draft is `bg-warning/15` and nothing else; selection `bg-primary/10` paints after it.

## Token definitions in globals

- `.dark` holds only differing values.
- Only `--body` is translucent (`--background` is reused as paint); dark `--body` stays below level 2 over the brightest wallpaper.
- Modals and fullscreen make the canvas opaque: both `:not(…)` guards sit on the same rules.
- `::selection` flips on solid-primary surfaces by matching the slot; add each new one there.
