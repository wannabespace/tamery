# Typography, density & radius

- `text-sm` primary labels, `text-xs` secondary, `text-2xs` micro.
- `--table-header-height` must match the data-table header, which has no fixed height.
- Kit `Table` `size="sm"` (grid density) inside popovers and inspectors.
- `tabular-nums` only where digits align; `font-mono` only for hosts and code shown as code, never identifiers.
- Weights: controls 400 (no `font-medium` on buttons); popup rows and tabs `font-row` except `SelectItem` (would reflow its trigger); `font-medium` for titles, labels, `TableHead`, `text-xs` chips.
- Radius scales with height and comes with the kit `size`; a `Select` popup takes its trigger's `size`. `rounded-3xl` only for the command palette and chat bubbles, `rounded-4xl` only for the composer. Nested radius = outer − padding.
- A control under or beside a surface takes that surface's tier.
