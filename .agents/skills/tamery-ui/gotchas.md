# Kit gotchas

Upstream traps and the house answer to each.

## base-ui / registry components

- `CommandItem` meta goes in `CommandShortcut`, row actions in flow after a `flex-1 min-w-0` block, never absolute; items mounting mid-search need `value`.
- A `Command` without `CommandInput` focuses its root on mount, or arrows are dead.
- A focusable control in a `CommandItem`: `tabIndex={-1}`, `preventDefault` on pointerdown, `stopPropagation` on pointerdown *and* click (cmdk selects on click), refocus `CommandInput` in `onSelect`.
- cmdk 1.1.1: groups never reorder by score (`shouldFilter={false}` + `defaultFilter`); query-fed lists control `value` with a first-option fallback (the highlight dies with its row) and scroll the highlighted row from its callback ref (controlled `value` scrolls a step behind, only on cmdk's keys).
- `PopoverContent` is a padded `w-72` form box: menu-like popovers pass `padding`, usually `w-auto`.
- `Menu.Item` closes on click (toggles: `closeOnClick={false}`); `NavigationMenu.Link` does not (navbar links pass `closeOnClick`).
- `render` puts children inside. Non-button triggers and `<Button render={<a/>}>` need `nativeButton={false}` + `aria-label`. A render wrapper owns position and shape, never the surface.
- Orientation is `data-orientation`: rewrite vendored `data-vertical:`.
- `Tabs.Panel` at a `0s` transition never unmounts the exiting panel: render only the active one.
- A popup root mounting already open skips its entrance: a dialog or drawer root sits above any keyed body, which stays inside the portal so it unmounts on close (or its hotkeys fire on a closed panel).
- A `Select` trigger is never narrower than its longest option: pass `size` to trigger and content. Its popup overlays the trigger, so `ItemText` and `select-value` share one layout.
- `backdrop-filter` inside a `Positioner` renders unblurred, so popups are opaque; glass only on non-portaled chrome.
- `Combobox` `items` are referentially stable; it resets typed text on close, so free text with suggestions is `Autocomplete`. `ComboboxValue` emits raw children: one span around icon + label.
- Never reset dialog state where it closes (still fading): reset on open, inside the content, or in `onOpenChangeComplete(false)`.
- Kit `Item` has a transparent hairline: full-bleed rows add `border-0`.
- `Field`/`FieldGroup` spacing is variants; a call-site `gap-*` means the wrong variant.
- `DialogFooter` is outside the `<form>`: the form gets an `id`, the button `form="<id>"`.
- A header text slot beside buttons is `min-w-0`, never `shrink-0`.
- Field errors show once `isBlurred`: custom controls forward `onBlur` to `field.handleBlur`.
- TanStack Form marks a field touched on every set: cascade resets pass `{ dontUpdateMeta: true }`.
- `Button`'s `active:translate-y-px` replaces layout transforms: never centre it with `-translate-y-1/2`.
- `InputGroup` sizes direct-child svgs only; each `InputGroupButton` size sets its icon size, and end buttons inset by `--button-size` (a new size or raw addon button sets it).
- Router `Link` doesn't tw-merge `activeProps.className`: use `data-[status=active]:`.
- `TooltipTrigger` replaces `data-slot`: select `button`, not `[data-slot=button]`.
- An un-gated tooltip appearing under the cursor makes its trigger's hover flicker.
- Tooltips never nest triggers; multi-node content is one block child (`TooltipContent` is `inline-flex`).
- A popup whose anchor scrolls out hides with `display` (it would slide to the window edge), never `invisible` (`visibility` rides a child's `transition-all`).

## Focus, keyboard, input

- Rings inside `overflow-hidden` use `focus-visible:ring-inset`.
- React Flow strips node outlines: cards use `in-[[aria-roledescription=node]:focus-visible]:focus-ring`.
- Form pages focus the first required field by id, never a "first input" query; paste-first pages focus the page.
- Hotkeys always `preventDefault()`; ⌘ vs Ctrl via `getOS(navigator.userAgent)`.
- A `target`-scoped hotkey goes deaf when the focused control unmounts: tab-wide shortcuts bind app-wide (`useHotkeys`, `ignoreInputs`, no `target`); container-only ones gate on the container holding focus.
- A menu action that swaps out its own trigger passes `finalFocus`, or base-ui's fallback steals focus; any control unmounting itself on press hands focus to the survivor.
- Page-sized scrollers and `tabIndex={-1}` containers are `outline-none`; an overflowing scroller with nothing tabbable gets `tabIndex={-1}` (else a Tab stop). A scrolling popup takes initial focus on the scroller.
- A field swapping its control on blur ignores blurs into its own buttons (`relatedTarget`).
- Text-field keys skip IME composition (`isComposing`); react-hotkeys does not.
- Desktop disables selection app-wide: prose needs `select-text`; repro with the `electron` class.

## Animation and layout

- A bare `duration-*`/`ease-*` without `transition-*` animates `all`.
- The kit's `enter`/`exit` keyframes omit `filter`, so `blur-in-*`/`blur-out-*` do nothing.
- `animate-none` doesn't cancel `animate-in/out`: make the classes conditional.
- `AnimatePresence` tracks direct children only: render keyed rows inline. Its `initial={false}` also snaps key-remounted `motion.*` deeper down: replay with `animate()` from an effect.
- `controls.set(label)` skips variant children: use `controls.start(label, { duration: 0 })`.
- `Reorder.Group` values are stable primitives; set `axis`.
- `motion.create(X)` lives in `x.motion.tsx`, never `.utils.ts` (TDZ cycle).
- Class or `data-*` changes on big containers restyle the subtree: page-level gates are inline styles or refs. Never blank a React-managed inline style imperatively.
- No `scrollIntoView` or bare `focus()` on mount in popups: set `scrollTop`, `focus({ preventScroll: true })`.
- A `lazy()` drawer body swaps mid-slide: render the preloaded module variable in a `'use no memo'` component.
- Raw error text uses `wrap-anywhere`, not `wrap-break-word`.
- No `content-visibility: auto` in scrollers; virtualize.
- Fades never cover scrollbars: `scroll-fade` only with `no-scrollbar`; hairline borders join `--scroll-fade-mask`.
- `dragConstraints` rescales `x`/`y` on resize: place with `left`/`top`, start `x`/`y` at 0.

## Panes (`motion-panels`)

- Classes written inside the package produce no CSS: style in the kit wrapper.
- Only the root group clips (`overflow: clip`); nested groups stay `visible`.

## Data, storage, tables

- Opaque pinned cells repeat `group-hover/row:bg-accent`.
- seitu `createWebStorageValue.set` is synchronous and wakes every value: debounce, never per frame. `useSubscription` deep-compares: pass `isEqual: Object.is`.
- `@tamery/table`'s `renderCell`/`renderHeader` are called, never rendered as `<Cell/>`; spread their `style` as-is.
- Per-scroll custom properties sit on the leaf or are `@property` `inherits: false`.
- Grid rows, cells and headers are `memo` boundaries: pass only stable props.
- Each grid header is a stacking context: nothing may hang past its edge.
- `setProperty` names are literal but `var()` unescapes: never `CSS.escape` column ids.
- Table skeletons pin the real column widths. A kit radius const goes on an `overflow-hidden` wrapper, never `Skeleton` (`require-static-classes`).
- A server-rendered virtual grid needs `initialRect`; column `var()`s carry size fallbacks.

## Code rendering

- Streamed answers use `smoothStream()` and no text animation: Streamdown's `animated` breaks streamed Markdown, and passing `streaming` restarts the per-block fade.
- App behaviour reaches answer Markdown through `Response` slots passed by context: a per-render `components` map remounts every block each chunk.
- Call `@streamdown/code`'s `highlight` only from `subscribe`. Code blocks keep `data-slot="code-block"` (the shiki dark rule targets it).
- Monaco language: `languageIds[dialect]` from `@tamery/monaco/query-language`, never `"sql"` (stock languages are dropped). Themes are `inherit: false` (a new language maps its tokens), keep `focusBorder` transparent and stay in step with shiki.
- View zones render in a detached React root (no context) and are `aria-hidden`: interactive content goes in an overlay widget.
- Ghost text: with the suggest list open the editor draws it and intercepts Tab; ask the AI once per text version; `suggest.preview` stays off.
- Never Monaco's hover widgets; marker hovers wear the kit tooltip (`monaco.css`).
- A rounded Monaco box never uses `overflow-hidden` (cuts the suggest list).

## Platform

- Electron `Menu.popup` click can fire after close: resolve on click. `packages/ui` stays electron-agnostic.
- Autofill: `autofill:shadow-*`, never `[box-shadow:…]` (erases rings).
- `div` triggers need `cursor-default select-none`.
- Hotkeys on a portaled popup bind to it held in state, passing none until it exists (`enabled: !!popup` still registers, and a `null` target falls back to `document`); a dialog shortcut mirroring a page one binds there too.
- Each `[data-base-ui-portal]` child is its own view-transition group; other portals need the same.
- A popover anchored to a virtual cell: one per grid in state, dropped on scroll.
- Tooltip content never changes mid-exit: latch it, clear in `onOpenChangeComplete(false)`.
- A flex `<fieldset>` (`Field`) ignores `min-h`: height rows from children.
- `InputGroup variant="flat"` only tops or ends a popup card; rows use `inset`.
- `NumberFlow` pads with a mask: zero `--number-flow-mask-height` to align, plain text `leading-none`.
- Base UI reads a function `anchor` once: pass the element.
- `#root` is `isolate`: nothing inside it paints over body portals such as the `Toaster`.
- A truncated value over a row link is its own `tabIndex={-1}` link as tooltip trigger, never a `pointer-events-auto` span (a dead spot).
