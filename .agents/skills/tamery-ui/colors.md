# Colors & surfaces

## Three darkness levels

1 canvas `bg-body` (app, tab strip, bare sidebar) · 2 surface `bg-background`/`bg-card` (panes, grouped lists, active tab) · 3 elevated `bg-input`/`bg-popover` (controls, menus).

- Level-2/3 boxes: `rounded-xl` + `ring ring-foreground/4`, never `border` (takes layout) or `ring-1`.
- Popups are opaque `bg-popover` ([gotchas.md](gotchas.md)); dark `--popover` stays between the pane and `--input`.
- A card on a level-2 pane is level 3 (`--card` equals `--background`).
- A grid's sticky header and pinned cells paint `bg-grid-surface`; a non-pane host sets `--grid-surface`.

## Shadows

Use the `--shadow-*` scale; never `shadow-[...]` or re-darkening at a call site (fix in globals). Control tiers (`2xs`–`sm`) stay near-invisible; elevated tiers are heavier in dark. Menu-like popups `shadow-xl`. Only the shadow shows which of two level-3 surfaces floats.

## Accent, muted, and the tint rule

- Emails use sRGB equivalents of the accent and light `muted-foreground`; fine print via `Base`'s `footnote`.
- Filled buttons hover opaque: `color-mix` with `--foreground` `in oklab` (never alpha; never `in oklch`, which rotates hue).
- `--accent` is the one hover surface: always `bg-accent`, never a tint or call-site colour; retune it per level in globals.
- Rows and controls hover `bg-accent`; keyboard cursors and dense full-bleed lists use `bg-foreground/10`.
- Rows on the translucent canvas hover `bg-foreground/5` and latch `/10` (`ghost-faint`); controls there keep solid fills.
- Controls inside an accent-hovering row use `ghost-faint`(`-muted`); ghost controls on tinted surfaces use `ghost-tint`(`-muted`).
- `--secondary` must stay visible on hovered rows; retune it with `--accent`.
- `--muted` is static fills only, never hover or code blocks. Skeletons are `bg-foreground/10`.
- Toggles latch via `aria-pressed`, never a className or `text-primary`. A calendar range's middle takes the latched tint, never `bg-muted` (it vanishes on a popover).
- Kit variants used as links carry `[a]:text-foreground`; one without a rest text colour renders blue.
- Selected rows are never `bg-primary`: sidebar menus use weight 550 over `bg-foreground/5`, other lists `bg-foreground/10`. List rows never draw a focus ring; focus is the cursor fill.
- In a sidebar menu `text-primary/75` marks tables only.
- Hairlines go `/4` → `/12` on hover and while open; static surfaces stay `/4`; checkboxes `/20` → `/35`.

## Status surfaces (alerts, banners)

- `border-<token>/25 bg-<token>/10 text-<token>`. A global banner's text stays `foreground` (type tokens miss 4.5:1).
- An invalid field: `text-destructive` message + `aria-invalid` ring; the label stays `foreground`.

## Cell highlights (data table)

Cursor, draft, error and selection share one square overlay inside the cell, strokes `inset-ring`. A draft is `bg-warning/15` only: no ring, italic, marker or coloured text. Selection `bg-primary/10` paints after drafts. Refetch flash: [motion.md](motion.md).

## Token definitions in globals

- Colour tokens are literal `oklch()`, never `var(--other)` (aliases inherit later alpha); only `--body` uses `var(--surface-alpha)`. `.dark` holds only differing values.
- Only `--body` is translucent; `--background` stays opaque (reused as paint). No `bg-body/N`; never `--body` as text, ring or border (except `apps/main`'s shell mask). Dark translucent `--body` must stay below level 2 over the brightest wallpaper.
- Modals and fullscreen are opaque: `:not(:has([data-slot$='-overlay']))` and `:not(.window-fullscreen, .opaque)` on the same rules. Re-check if a virtualized list ever renders `data-slot` per row.

## Text selection

`::selection` flips on solid-primary surfaces by matching the slot, not a class; add each new solid-primary surface there.
