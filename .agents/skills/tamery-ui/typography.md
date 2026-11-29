# Typography, density & radius

- Import Geist's `wght-italic` file too, or `italic` is a faked slant. Monaco's `fontFamily` names the `--font-mono` family.
- `text-sm` primary labels, `text-xs` secondary, `text-2xs` micro.
- `--table-header-height` must match the data-table header, which has no fixed height.
- Kit `Table` has two tiers: default (a macOS list header) and `size="sm"` (the data grid's density), the one for tables inside popovers and inspectors. Other rows are a kit change, never call-site `td`/`th` dials.
- `tabular-nums` only where digits align. `font-mono` only for hosts and code shown as code, not identifiers or one-line SQL previews.
- Weights: controls 400 (no `font-medium` on buttons); popup rows and tabs `font-row` except `SelectItem` (would reflow its trigger); page-surface rows 400, selected sidebar row 550; `font-medium` for titles, labels, `TableHead`, `text-xs` chips.
- Radius scales with height: `h-8`+ controls `rounded-xl`, `h-7` `rounded-lg`, chips and menu items `rounded-md`–`rounded-lg`, floating containers `rounded-xl`. It comes with the kit `size`; never override it or hand-set `h-*`. A `Select` popup takes its trigger's `size`. `rounded-3xl` only for the command palette and chat bubbles, `rounded-4xl` only for the composer. Nested radius = outer − padding.
- A control under or beside a surface takes that surface's tier.
