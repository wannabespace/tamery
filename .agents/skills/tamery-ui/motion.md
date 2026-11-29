# Motion

## Principles

- **Interruptible**: the replacement inherits the cut-off velocity (motion, not CSS transitions); no state may be correct only after an animation finishes.
- **Drags move from the first pixel**, animate nothing while down and stop any fold they interrupt; a threshold decides only the outcome.
- **Commit by cost**: reversible visual outcomes resolve live (Escape restores the start); anything persisted or run commits once on release.
- **Enter and leave from where the surface lives** (drawers right, panes from their seam, popups from their anchor); never fade in place.
- **Frequency is the budget**: held-key repeats get no animation; popups `data-open:duration-150 data-closed:duration-100` on the house curve; longer curves only for rare, page-sized moments. The grid's cell editor does not animate.

## Recipes

- `motion` for interruptible animation; CSS only for pure colour/opacity hovers.
- House curve: the `ease-house` token, never a hand-written `cubic-bezier`; 150–300ms. No whole-panel opacity fades or hover layout shifts.
- A `transition-[…]` list names every property the element's state variants change; rings are `box-shadow`, which `transition-colors` misses.
- Ghost buttons hover instantly. Nothing keyed to a keyboard list's highlighted row transitions.
- **Definition rows never animate**; their skeleton→content exit runs at `duration: 0`.
- **Virtualized reorder**: no motion `layout` with tanstack-virtual; animate `y` to `virtualRow.start` under stable keys, `duration: 0` while searching.
- **Navigator sections and its search field swap instantly**.
- **Two panels in one slot**: `AnimatePresence mode="popLayout"`, opacity + small `x` in the push direction.
- **Dock items** (`GridBar`) fold `width` + opacity; a separator is keyed by the item after it.
- **Collapse**: animate `gridTemplateRows` `0fr` ↔ `1fr` around a `min-h-0 overflow-hidden` child.
- **Rotating or swapping one line of text**: `AnimatePresence mode="popLayout" initial={false}` keyed by the text, `y: 100%` in, `-100%` out, inside `relative overflow-hidden`; none under reduced motion. A swap riding a heavy commit keys on `useDeferredValue` and animates a `transform` string, or it arrives finished.
- **Page forms rise in** with staggered blocks.
- **A refused action shakes its control** (not under reduced motion) and says why in its own text, never a toast.
- **Blur** (`filter`) animates only where a Retina performance trace drops no frames, and never loops.
- **Conditional notes** use `MotionCollapse` under `AnimatePresence initial={false}`, keyed per condition; it clips with `clip-path`, never `overflow-hidden` (cuts focus rings). It folds a flex parent's `rowGap` into its height; grid parents (kit dialogs) still snap.
- **One popover for a row of triggers**: `createPopoverHandle` + `PopoverContent detached`, never one per trigger (flicker).
- **Tab content swap** (`AnimateView`, `$tabId.tsx`) renders from `useDeferredValue` of the route ids, since sync commits start no view transition, keyed on resource id + tab id. Page-level only: in-page swaps, or content re-rendering through transitions while shown, use `AnimatePresence`. `globals.css` keeps the root out of the capture and lets the pointer through, so the page stays live.
- **The grid cursor jumps; its scroller glides** 120ms, restarting per key repeat; never `behavior: 'smooth'`.
- **Data-grid columns animate through per-column custom properties**, never per-cell motion; order commits on release. Write shifts through a `MotionValue`: `animate(element, { '--var': … })` ignores `setProperty`.
- **Reorderable strips**: `Reorder.Group`, `layout="position"` only while dragging.
- Scroll-edge cues are `scroll-fade`/`scroll-fade-x`, never scroll listeners; on `ScrollArea` via `viewportClassName`. The data table has none.
- **Changed cells flash** `bg-primary/20` once, re-keyed per change, cleared when the fade ends.
- **Unknown-length work**: `Progress value={null}`, settling to `success` (the one place a finished run turns green), `destructive` or empty; only for long, rare waits (else `Spinner`), never travelling dots.
- **Refetching values pulse** (gate on `isFetching`); only first load gets a skeleton.
- **`MeshBackground`** mounts immediately and fades in through its wrapper; never a mount timer.
- **Marketing** (`apps/main`): motion is the feature doing its job in under two seconds, never a plain fade. One `FeatureStage` per chapter plays once in view, `FeatureCard`s rest finished. Pictures replay on click and on hover after a real mouse move (`pointerType === 'mouse'`, non-zero movement), rewinding via `REWIND`, never snapping or reversing. Typed characters use `display`, never opacity.

## Pane folds

- Content rides the fold through the pane's presence props, never a second clock; `initial` is the closed state.
- Pivot `scale` on the pane's still edge; never animate the content's size or add a compensating `translate`.
- Content stays mounted once opened; `keepMounted={false}` only where mounting is cheap.
- `pin` only content that bleeds to its edges and centers nothing (not cards, not the grid).
- Drags never animate; reduced motion folds at `duration: 0`.
