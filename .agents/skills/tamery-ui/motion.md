# Motion

## Principles

- **Interruptible**: the replacement inherits the cut-off velocity (motion, not CSS transitions); no state is correct only after an animation ends.
- **Drags move from the first pixel**, animate nothing while down and stop any fold they interrupt; a threshold decides only the outcome.
- **Commit by cost**: reversible visual outcomes resolve live (Escape restores the start); anything persisted or run commits once on release.
- **Enter and leave from where the surface lives** (drawers right, panes from their seam, popups from their anchor); never fade in place.
- **Frequency is the budget**: held-key repeats and the grid's cell editor never animate; popups `data-open:duration-150 data-closed:duration-100`; longer curves only for rare page-sized moments.

## Recipes

- `motion` for interruptible animation; CSS only for colour/opacity hovers. Curve `ease-house`, never a hand-written `cubic-bezier`; 150–300ms. No whole-panel opacity fades or hover layout shifts.
- A `transition-[…]` list names every property its state variants change; rings are `box-shadow`, which `transition-colors` misses.
- **Instant**: ghost-button hovers, anything keyed to a keyboard list's highlighted row, definition rows (skeleton exit at `duration: 0`), Navigator sections and its search field.
- **Virtualized reorder**: no `layout` with tanstack-virtual; animate `y` to `virtualRow.start` under stable keys, `duration: 0` while searching.
- **Two panels in one slot**: `AnimatePresence mode="popLayout"`, opacity + small `x` in the push direction.
- **Swapping one line of text**: `AnimatePresence mode="popLayout" initial={false}` keyed by the text, `y: 100%` in, `-100%` out; none under reduced motion. A swap riding a heavy commit keys on `useDeferredValue` and animates a `transform` string, or it arrives finished.
- **A refused action shakes its control** (not under reduced motion).
- **Blur** (`filter`) animates only where a Retina performance trace drops no frames, and never loops.
- **Conditional notes**: `MotionCollapse` under `AnimatePresence initial={false}`, keyed per condition; it clips with `clip-path`, never `overflow-hidden` (cuts focus rings).
- **One popover for a row of triggers**: `createPopoverHandle` + `PopoverContent detached`, never one per trigger (flicker).
- **Only a tab swap is a view transition** (`AnimateView` around tab content, from `useDeferredValue` of the route ids: sync commits start none); any other swap (Navigator too) is `AnimatePresence`.
- **The grid cursor jumps; its scroller glides** 120ms, restarting per key repeat; never `behavior: 'smooth'`.
- **Data-grid columns animate through per-column custom properties**, never per-cell motion; order commits on release. Write shifts through a `MotionValue`: `animate(element, { '--var': … })` ignores `setProperty`.
- **Reorderable strips**: `Reorder.Group`, `layout="position"` only while dragging.
- Scroll-edge cues are `scroll-fade`/`scroll-fade-x` (on `ScrollArea` via `viewportClassName`), never scroll listeners.
- **Changed cells flash** `bg-primary/20` once, re-keyed per change.
- **Unknown-length work**: `Progress value={null}`, only for long, rare waits (else `Spinner`); it settles to `success`, the one place a finished run turns green.
- **Refetching values pulse** (gate on `isFetching`); only a first remote load gets a skeleton, local collections await in the route loader.
- **Marketing** (`apps/main`): motion shows the feature doing its job in under two seconds, never a plain fade; pictures play once in view and replay on click or a real mouse hover, rewinding via `REWIND`.

## Pane folds

- Content rides the fold through the pane's presence props, never a second clock; `initial` is the closed state.
- Pivot `scale` on the pane's still edge; never animate the content's size or add a compensating `translate`.
- `pin` only content that bleeds to its edges and centers nothing (not cards or the grid).
- Reduced motion folds at `duration: 0`.
