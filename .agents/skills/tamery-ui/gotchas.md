# Kit gotchas

Upstream traps and the house answer to each. Read before debugging a kit component.

## base-ui / registry components

- `CommandDialog` is only a Dialog shell: wrap contents in `<Command>` or cmdk crashes.
- `CommandItem`'s check takes space only with `data-checked`. Right-aligned meta goes in `CommandShortcut`; row actions in flow after a `flex-1 min-w-0` block, never absolute. Items mounting mid-search need `value`.
- A `Command` without `CommandInput` focuses its root on mount, or arrows are dead.
- A focusable control in a `CommandItem`: `tabIndex={-1}`, `preventDefault` on pointerdown, `stopPropagation` on `onPointerDown` *and* `onClick` (cmdk selects on click), refocus `CommandInput` in `onSelect`.
- cmdk 1.1.1: groups never reorder by score (`shouldFilter={false}` + `defaultFilter`); the highlight is lost when it unmounts with siblings, so query-fed lists control `value` with a first-option fallback; a controlled `value` scrolls one step behind, so scroll the highlighted row from its callback ref; it scrolls only on its own keys, so a menu driven from a textarea scrolls its highlight itself.
- `PopoverContent` defaults to a padded `w-72` form box; menu-like popovers need `padding` and usually `w-auto`.
- `DropdownMenuLabel` needs a `DropdownMenuGroup` parent.
- `Menu.Item` closes on click (toggles: `closeOnClick={false}`); `NavigationMenu.Link` does not (navbar links pass `closeOnClick`).
- `render` puts children inside. Non-button triggers need `nativeButton={false}` + `aria-label`, as does `<Button render={<a/>}>`. A render wrapper owns position and shape, never the surface.
- Orientation is `data-orientation`; rewrite vendored `data-vertical:`. A fixed-height vertical separator passes `h-4!`.
- `Tabs.Panel` at a `0s` transition never unmounts the exiting panel: render only the active one.
- A popup root mounting already open skips its entrance: a dialog or drawer root sits above any keyed body. Keep the body inside the portal so it unmounts on close, or its hotkeys fire against a closed panel.
- A `Select` trigger is never narrower than its longest option; pass `size` to trigger and content. Its popup overlays the trigger, so `ItemText` and `select-value` share one inner layout.
- `backdrop-filter` inside a `Positioner` renders unblurred, so popups are opaque; glass only on non-portaled chrome.
- `Combobox` `items` must be referentially stable.
- Free text with suggestions is `Autocomplete`; a `Combobox` resets typed text on close.
- `ComboboxValue` emits raw children: wrap icon + label in one span.
- The combobox search's ring suppression needs `!` (the `:has()` ring outranks `in-*`).
- Never reset dialog state where it closes (still fading): reset on open, inside the content, or in `onOpenChangeComplete(false)`.
- Kit `Item` has a transparent hairline: full-bleed rows add `border-0`.
- `FieldLabel` around a `Field` is the choice card; prefer it to `Item` rows.
- Kit `Alert` is `w-full`: with `mx-*` add `w-auto`.
- Kit `AlertAction` is absolute and the `Alert` reserves `pr-18`, room for one `xs` button: with two, the title runs under them. Put them under the text in a plain `div` (`col-start-2 mt-1.5 flex gap-1.5`) instead of `AlertAction`, as the chat error does.
- A vertical `Field` stretches children: others need `w-fit`.
- `Field`/`FieldGroup` spacing is variants; a call-site `gap-*` means the wrong variant.
- `DialogFooter` is outside the `<form>`: the form gets an `id`, the button `form="<id>"`. `Form` sets `noValidate`.
- A dialog's column grows to its widest child's min-content: children holding truncated text need `min-w-0`.
- A header slot holding text beside buttons is `min-w-0`, never `shrink-0`: a `shrink-0` slot with a long note pushes its buttons out of the card (the safe storage note on a Run card).
- Field errors show once `isBlurred`: custom controls forward `onBlur` to `field.handleBlur`.
- A router blocker sees Back only after `popstate`; a library limit.
- `<label for>` cannot name a `div` trigger: use `aria-labelledby`.
- `FieldError` is a button, so its host control renders as a `div` and styles `data-disabled:`.
- `Button`'s `active:translate-y-px` replaces layout transforms: never centre it with `-translate-y-1/2`.
- `InputGroup` sizes direct-child svgs only; every `InputGroupButton` size sets its own icon size.
- A ghost icon button beside a filled input reads shorter: match surfaces (`outline`), never grow it.
- Router `Link` doesn't tw-merge `activeProps.className`: use `data-[status=active]:`.
- sonner `unstyled` drops stacked-toast hiding and the icon box's `relative`; the kit toast restores both.
- `TooltipTrigger` replaces `data-slot`: select `button`, not `[data-slot=button]`.
- Input-group end buttons inset by `--button-size`: a new button size or raw addon button sets it.
- An un-gated tooltip appearing under the cursor makes its trigger hover flicker.
- Tooltips never nest triggers; multi-node content is one block child (`TooltipContent` is `inline-flex`).
- A popup whose anchor scrolls out hides with `display` (it would slide to the window edge), never `invisible` (`visibility` rides a child's `transition-all`).
- A `steps` slider's thumb ring is plain ring classes: `focus-ring`'s `transition-none` makes it jump while the fill glides.
- A vertical `Attachment` never pairs with `sm`/`xs`: their media width beats `w-full`.
- A stretched `ItemLink` keeps other controls as siblings, never nested in the anchor.
- TanStack Form marks a field touched on every set: cascade resets use `setFieldValue(…, { dontUpdateMeta: true })`.

## Focus, keyboard, input

- `autoFocus` covers only first render: focus interaction-mounted fields from a ref callback or keyed effect.
- Rings inside `overflow-hidden` use `focus-visible:ring-inset`.
- React Flow strips node outlines: cards use `in-[[aria-roledescription=node]:focus-visible]:focus-ring`.
- Form pages focus the first required field by id, never a "first input" query; paste-first pages focus the page.
- Hotkeys always `preventDefault()`; ⌘ vs Ctrl via `getOS(navigator.userAgent)`.
- A `target`-scoped hotkey hears every descendant and goes deaf when the focused control unmounts: tab-wide shortcuts bind app-wide (`useHotkeys`, `ignoreInputs`, no `target`); gate container-only bindings on the container holding focus.
- A menu action that swaps out its own trigger passes `finalFocus`, or base-ui's fallback steals focus.
- Page-sized scrollers and `tabIndex={-1}` containers are `outline-none`.
- A scrolling popup takes initial focus on the scroller itself.
- An overflowing scroller with nothing tabbable becomes a Tab stop: give it `tabIndex={-1}`.
- Collapsed `ResizablePanel`s stay mounted, so they are `inert`.
- A field swapping its control on blur ignores blurs into its own buttons (`relatedTarget`).
- A control that unmounts itself on press hands focus to the survivor.
- Text-field keys skip IME composition (`isComposing`); react-hotkeys does not.
- Desktop disables selection app-wide: prose needs `select-text`; repro with the `electron` class.

## Animation and layout

- A bare `duration-*`/`ease-*` without `transition-*` animates `all`.
- The kit's `enter`/`exit` keyframes omit `filter`, so `blur-in-*`/`blur-out-*` do nothing.
- `animate-none` doesn't cancel `animate-in/out`: make the classes conditional.
- `AnimatePresence` tracks direct children only: render keyed rows inline.
- `AnimatePresence initial={false}` also snaps key-remounted `motion.*` deeper down: replay with `animate()` from an effect.
- A width-animated panel's content key is minted in the opening interaction; never block first paint on the network.
- `controls.set(label)` skips variant children: use `controls.start(label, { duration: 0 })`.
- `Reorder.Group` values are stable primitives; set `axis`.
- `motion.create(X)` lives in `x.motion.tsx`, never `.utils.ts` (TDZ cycle).
- Class or `data-*` changes on big containers restyle the subtree: page-level gates are inline styles or refs.
- Never blank a React-managed inline style imperatively.
- No `scrollIntoView` or bare `focus()` on mount in popups: set `scrollTop`, `focus({ preventScroll: true })`.
- A `lazy()` drawer body swaps mid-slide: render the preloaded module variable in a `'use no memo'` component.
- Raw error text uses `wrap-anywhere`, not `wrap-break-word`.
- Centre a 1px line with layout, not padding.
- No `content-visibility: auto` in scrollers; virtualize.
- Fades never cover scrollbars: `scroll-fade` only with `no-scrollbar`; hairline borders join `--scroll-fade-mask`.
- A sticky header on the translucent canvas is an overlay sibling with a mask gap, forwarding `wheel`.
- The chat sets no `scrollAnchor`; provider `autoScroll` holds the bottom.
- `dragConstraints` rescales `x`/`y` on resize: place with `left`/`top`, start `x`/`y` at 0.

## Panes (`motion-panels`)

- Classes written inside the package produce no CSS: style in the kit wrapper.
- The separator outranks in-pane sticky layers, below popups.
- Only the root group clips (`overflow: clip`); nested groups stay `visible`.

## Data, storage, tables

- Opaque pinned cells repeat `group-hover/row:bg-accent`.
- seitu `createWebStorageValue.set` is synchronous and wakes every value: never per frame; debounce.
- seitu `useSubscription` deep-compares: pass `isEqual: Object.is`.
- `@tamery/table`'s `renderCell`/`renderHeader` are called, never rendered as `<Cell/>`; spread their `style` as-is.
- Per-scroll custom properties sit on the leaf or are `@property` `inherits: false`.
- Grid rows, cells and headers are `memo` boundaries: pass only stable props; check render counts.
- Each grid header is a stacking context: nothing may hang past its edge.
- `setProperty` names are literal but `var()` unescapes: never `CSS.escape` column ids.
- Table skeletons pin the real column widths (`ch` bars, same width classes).
- A skeleton copying a kit surface's radius takes the kit's exported const on an `overflow-hidden` wrapper: `require-static-classes` rejects a const on `Skeleton` itself.
- A server-rendered virtual grid needs `initialRect`; column `var()`s carry size fallbacks.

## Code rendering

- Streamdown needs its `@source` in globals. `ResponseCodeBlock` takes over via `components.code` (branch on `'data-block' in props`, drop `node`).
- Streamdown ships its own spacing: `Response`'s prose replaces it, lists `list-outside`.
- Streamed answers use `smoothStream()` and no text animation: Streamdown's `animated` breaks streamed Markdown, and passing `streaming` restarts the per-block fade.
- App behaviour reaches answer Markdown through `Response` slots passed by context: a per-render `components` map remounts every block each chunk.
- Call `@streamdown/code`'s `highlight` only from `subscribe`.
- Shiki dark needs the globals `!important` rule; keep `data-slot="code-block"`.
- Monaco language: `languageIds[dialect]` from `@tamery/monaco/query-language`, never `"sql"` (stock languages are dropped). Keep Monaco themes in step with shiki.
- Monaco themes `inherit: false`: a new language maps its tokens.
- View zones render in a detached React root (no context) and are `aria-hidden`: interactive content goes in an overlay widget.
- Ghost-text editors set `quickSuggestions.other: 'on'`.
- With the suggest list open, the editor draws ghost text itself and intercepts Tab; ask the AI once per text version; `suggest.preview` stays off.
- Monaco outlines focused kit controls in the editor; themes keep `focusBorder` transparent.
- Never Monaco's hover widgets; marker hovers wear the kit tooltip via `--vscode-*` vars (its stylesheet loads after ours), font `!important`.
- A rounded Monaco box never uses `overflow-hidden` (cuts the suggest list).

## Platform

- Electron `Menu.popup` click can fire after close: resolve on click. `packages/ui` stays electron-agnostic.
- Autofill: `autofill:shadow-*`, never `[box-shadow:…]` (erases rings); `InputGroupInput` inherits radius.
- `div` triggers need `cursor-default select-none`.
- Hotkeys on a portaled popup: hold it in state, pass no hotkeys until it exists (not `enabled: !!popup`: a disabled binding still registers, and a `null` target falls back to `document`). A dialog shortcut mirroring a page shortcut binds to the dialog popup.
- Each `[data-base-ui-portal]` child is its own view-transition group; other portals need the same.
- `LoadingContent` is `flex gap-2`: wrap mixed labels in one span.
- A popover anchored to a virtual cell: one per grid in state, dropped on scroll.
- Tooltip content never changes mid-exit: latch it, clear in `onOpenChangeComplete(false)`.
- A flex `<fieldset>` (`Field`) ignores `min-h`: height rows from children.
- `InputGroup variant="flat"` only tops or ends a popup card; rows use `inset`.
- CSS masks clip shadows: mask a wrapper reaching past them.
- Scroll containers clip outer rings: keep `SidebarContent`'s padding/negative-margin pair.
- `NumberFlow` pads with a mask: zero `--number-flow-mask-height` to align, plain text `leading-none`.
- Unsized icons take the host's size: icons that keep theirs carry `size-*`.
- React bubbles portal clicks to parents: check `currentTarget.contains(target)`.
- Base UI reads a function `anchor` once: pass the element.
- The `Toaster` portals to `document.body`: `#root` is `isolate`, so nothing inside it paints over body portals; its `z-60` sits under the window-too-small cover.
- A truncated value over a row link is its own `tabIndex={-1}` link as tooltip trigger, never a `pointer-events-auto` span (a dead spot).
