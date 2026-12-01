# Native macOS patterns

## Principles

- **The target is the whole surface, not the glyph**: a control clickable only on its ink must be aimed at.
- **Anticipate the pointer, not the click**: warm committed work when intent shows; hover only reveals, never navigates, selects, saves or opens a window.

## Window chrome

- Window blur dims chrome through tokens with no transition (AppKit snaps). `body` is `overscroll-none`; inner scrollers keep native bounce. Nothing branded under the traffic lights.
- The window is inset: a control sits at the edge of what it acts on; a context menu opens at the pointer.
- **Minimum window size**: `MIN_WINDOW_WIDTH`/`MIN_WINDOW_HEIGHT` are the one source for Electron's clamp and the `window-too-small` cover (zoom and web have no clamp); detect with a module-level seitu media query, never a resize listener.
- **Boot shell** (`apps/app/src/shell.tsx`, one per router layout): hook-free and Node-safe; classes shared with live chrome come from exported consts, never copies; repeated chrome is keyed by data attribute, never id. Workspace panels draw into `data-shell-left`/`-right`/`-bottom` placeholders sized from `shell-layout`, which the workspace layout writes. `boot.ts` reads raw localStorage, never imports seitu (render-blocking) and never retypes a key or default. `[data-shell]` rules stay unlayered: inside `@layer base` a `display:none` loses to a utility. Dev cannot show the pre-JS paint; check timing on a build. The chat shell's composer stand-in hands off by reading the live shell textarea until something takes it (the composer can mount before the shell goes).

## Controls

- **Controls** have no border (a transparent slot, so focus never shifts layout); focus is `focus-ring`, invalid `invalid-ring`, never a call-site `ring-*` or `border-destructive`. The ring snaps on, only fades out, always accent.
- **Disabled = `opacity-50` + no pointer events on the whole visible control**; a composite reads it off its input (`has-[input:disabled]:`), or a locked picker looks live.
- A menu trigger takes no tooltip. A button acts or opens a menu, never `+` plus caret.
- **Icon-only buttons are `IconButton`/`CopyIconButton`**, never a hand-built `Tooltip` around a `Button`. Hugeicons only, `strokeWidth={2}`; a glyph flipping with state is one icon with a ternary. A toggle's glyph names its state, never a latched fill.
- **Shortcuts render through `ShortcutKbd` by id**, never a hand-built `Kbd`, and never in a button's label: pass it as the `Tooltip`'s `shortcut` prop so ⌘-hold shows it (hard rule 13), none while disabled.
- **Nav fires on mousedown** (`~/components/link.tsx` or `pressNavProps`, never router `Link`); menu items activate on click.
- Rich tooltip content is an `openOnHover` `Popover`. The 600ms first-tooltip delay lives only on `TooltipProvider`.
- **Column facts read as SQL clauses** (`PRIMARY KEY`, `REFERENCES users(id)`), never paraphrases; except `NULLABLE` (a bare `NULL` reads as a value).
- A command, file or name in a sentence is `InlineCode`, never a bare `font-mono` span.
- **A secret is masked unless revealed or edited**; an idle multi-line one is a read-only one-line password input (a masked textarea shows partial lines).
- A one-of-few choice is a flat `Select`; `Tabs` only switch panels; a toggle is an `OptionField`, checkboxes select rows.
- **A server-rendered page awaits only what its header needs**: the table is its own Suspense boundary, never a page-level skeleton. Skeletons and the route spinner appear only after 150ms, the spinner only on a pathname change.

## Keyboard and focus

- **The Navigator is the keyboard's home**: an Escape no surface consumed lands in its search (`navigator/keyboard.ts`), a hidden field that stays mounted and focused (typing reveals it, focus never does), so every surface's Escape steps must consume the key.
- A grid never grabs focus on mount; opening a table focuses it via `focusGridWhenReady`.
- **⌘. opens the focused thing's menu** (`aria-activedescendant`, else a dispatched `contextmenu`), so right-click actions need no hotkeys of their own.
- **A search field moving a highlight over a list is a combobox** (`role`, `aria-expanded`, `aria-controls`, `aria-activedescendant`), or screen readers announce nothing.
- Page keys bind on a focused `tabIndex={-1}` root, which runs before a control's keydown, so ⌘↩ never toggles a switch. Focus never falls to `body`.

## Popups and menus

- Context menus are always `AppContextMenu`, destructive item last after a separator. Every action item has an `icon` with an `sfSymbols` entry, or the native menu shows none; a symbol newer than the running macOS typechecks but renders empty.
- A row menu acts only on its row. **Open in New Window**'s target must exist before the window opens.
- The ⋯ (`AppMenuButton`) is always visible (except Navigator rows), trailing, and its items also open on right-click. A row's fill follows the states that reveal its actions, never the button's own hover.
- Popups stay 8px off the window edge and never outgrow it. Only `Select` and `Combobox` match the anchor width.
- **A popup listing a database's objects never renders them all**: cap at the first matches (`Combobox` `limit`, `SearchSelectField`, or cmdk `shouldFilter={false}` plus slicing).
- **Command popups**: state is rows in the one `CommandList`; a picker lives in the same popover, never a child popover; a hover-only ✕ is never the only way out. Name lists search by label substring, never cmdk's fuzzy score. A pick-many list is a flat `Command`, never checkboxes.
- A hidden control still holds its space; a hover-revealed one never moves out from under the pointer.

## Messages, alerts, and status

- **An `Alert` reports what already happened.** A pending action's consequence lives on the action (`warning`/`destructive`, the real verb); a confirmation dialog only for an action with no undo and no draft.
- **Failures are inline, never a toast**: an inline `Alert` in forms, DDL and the chat; a rejected cell value keeps its editor open; a refused action shakes ([motion.md](motion.md)). Session expiry still toasts.
- **A failure alert is help, not an alarm** (`variant="error"`): the plain cause first, the raw error behind a disclosure, remedies as buttons, Explain with AI sending only redacted values.
- A pane error's title names what failed; the database's message sits in a masked card, never a guessed hint. A table's remedy is **Ask AI**, never Retry (refresh is the tab bar's). A value the app could only guess stays blank.
- **An action the context or role forbids is disabled with its reason in a tooltip**, keeping `focusableWhenDisabled` (a native disabled button fires no pointer events). A plan gate stays enabled and opens the upsell modal.
- Empty states are kit `Empty` with nothing added but a way back to work; on the translucent canvas use `IconEmpty variant="elevated"` (the default tile is a dead patch).
- Counters are a `Skeleton` until known, never a premature `0`; spent state is `disabled:opacity-100`, never a span swap.
- Server banners use the last response (localStorage) as `placeholderData`, so they are up on first paint.

## Forms

- **One form per thing**: editing opens the filled-in creation form, never a second form or dialog; a form grows from its fields' values, never a mode switch.
- **Forms are `useAppForm` + kit `Form`**, never `useState`s or a raw `<form>` (browser bubbles preempt the house errors); a Save outside submits by `form=<id>`. Call sites write label, options and prose, never `Field` + `Label` + control wiring.
- Validation is one `z.custom<Draft>().and(z.object({ …checked fields }))` on `onChange` **and** `onMount`, refinements passing `whenValid` (`~/lib/form`: one mark at a time); never `onSubmit` alone (the next press is refused before validation re-runs and every mark disappears).
- **Save is disabled by "nothing changed", never by "not valid"**; a form with no object behind it has always changed. `changed` compares against the opening draft, never the row (the seed normalizes, so a re-derived diff arms the destructive label on an untouched form).
- `onSubmit` calls `mutate`, never `mutateAsync`: `onSuccess` owns invalidation, the toast and closing.
- **A field error takes no vertical space and never names a user value** (its portalled tooltip escapes `data-mask`); it marks the control from inside (`FieldInvalidProvider`).
- A file path is a typed input storing a `~`-relative path; a web file input gives no path and hides dotfolders.
- **Leaving Edit with unsaved changes asks first** (router blocker + `AlertDialog`); never veto `beforeunload`, which in Electron silently cancels closing the window.
- **A paste fills only what it names** and keeps typed values, unless it names another target, which replaces the old one; changing the Engine clears the same way, so a token never follows to another host. A value no row shows is never saved.
- Agent setup shows secrets masked and copies them real; never claim "connected" from a client merely seen once.

## Panes

- Splits are the kit `Resizable*` over `motion-panels`, styled only in the kit wrapper ([gotchas.md](gotchas.md)): pixel sizes, exactly one unsized pane per group, controlled state in seitu values (bounds in `lib/constants.ts`).
- **A width is a habit, not a property of the database**: pane sizes are global (the runner's results height is per tab).
- A sized pane drags by its edge; the separator only adds grip, keys and double-click and takes no flow space.

## Navigator and tabs

- **32px chrome strips**: `icon-xs` buttons, never an added `size-*`; full-height items `h-full`.
- **Tab strip**: ✕ overlays the label on hover, never reserving space; contextual controls stay mounted and `disabled`; active state is surface and colour, never weight (it re-measures the tab); one Tab stop.
- **The sidebar holds no action icons**: an action lives on the surface it changes, the title bar only what applies everywhere (except a row's hover actions).
- Status marks mark only the non-default state, with a kit `Tooltip`, never a native `title`. A connection's label rides beside its name wherever connections are listed flat (two often share a name).

## Lists and tables

- **Labels align by text, not by block**: a heading takes the rows' inset from `smallItemInsetClassName`, never a copied padding.
- Data grid: hairlines, no zebra; cells read as sans; skeleton bars never use `Math.random`. `ColumnResizeHandle` is the only resizer.
- **A header click cycles sort** asc → desc → off on that column, ⇧ adding a level, so a stray click never wipes a multi-level sort. A press past a few px reorders; header controls, portalled menus and a press closing a cell edit never sort. A popover over the header is table-level (the header's drag and menu handlers would take its events).
- **A cell edit commits like a Finder rename**: clicking elsewhere applies, leaving the window does not. A well-formed foreign key applies (the engine judges the constraint). **Default** only where the engine can write DEFAULT in an UPDATE. The edit's text lives in the cursor store, so it survives scrolling out.
- **Edits and new rows are drafts**, saved in one transaction and reviewed in one drawer (`core/drafts/review-drawer.tsx`) whose discards are always visible (keyboard users cannot reach hover-revealed ones).
- **`GridBar` holds pending and selection actions, never the toolbar**, whose filter field would shift. Summary stats are plain `tabular-nums`, never `NumberFlow` (they change on every arrow press); integer sums use `BigInt` (drivers return `bigint` as text and `Number` rounds past 2⁵³).
- Identical rows share one `rowIdentity` key, so counts count rows, not keys.
- **References peek, never navigate**: one read-only peek per grid ([gotchas.md](gotchas.md) → Platform).
- A document's identity label is its primary key, else its first unique constraint, never a guessed name column.
- Foreign-key filters compile to `IN (SELECT …)`, so Copy-as-code hides the ORM formats while one is active.

## Chat

- **A chat is a tab, never a side pane**; switching or starting one aborts nothing, only stop does.
- **Typing anywhere in a chat goes to its composer** unless a field, editor, grid or popup owns the key. The composer stays the same element when the first message moves it, keeping draft and focus.
- A silent recording is never sent (the model invents words for silence).
- **Mentions**: the composer highlight widens with `ring-2`, never padding (it shifts off the text); a sent chip has no vertical padding (an inline-block `button` grows the line) and hovers by fill, never ring or shadow (the clamped bubble clips them).
- **Model picker**: a fixed list height, never a cap (it opens upward, so a resizing list moves the search under the caret). Its options submenu binds keys in the capture phase so the slider never takes them.
- **Assistant turns render every part** (a text-only join loses tool work); consecutive tool parts are one block (`toBlocks`). Statements, approvals, notes and subagents never fold (folded away, the model re-typed them as a Markdown table).
- **Streaming has no text animation** ([gotchas.md](gotchas.md) → Code rendering). Scrolling is the kit `MessageScroller`, whose scrollbar never hides during autoscroll (it would blink); the turn rail reads `useMessageScrollerVisibility`, never its own observers.
- A reasoning part with no text renders nothing (Anthropic sends signature-only parts).
- The user turn's action row is absolutely placed in the gap (an in-flow hidden row doubles it). Progress sits in a 24px slot the actions row replaces, so nothing reflows.
- The first-token wait tracks the request (`submitted || streaming`), never "the last turn is unanswered" (a turn failing before its first chunk persists nothing).
- The chat suspends on its collections (`useLiveSuspenseQuery`), never `useLiveQuery` plus a ready gate: zero rows is ambiguous until sync lands.
- One session hook (`use-chat-session.ts`) and one body (`ChatConversation`) serve chat tabs and subagent views. Messages to a working subagent always queue (stopping would fail its report).
- **Every statement is one `StatementCard`** on the level-3 `ToolCard` (level 2 vanishes on the transcript), naming connection `/ database` (a name alone can read as a statement). An error is a destructive icon plus full-ink text, never red mono (it melts into the SQL).
- **A pending change is the same card** with Decline and Run, replacing any confirmation dialog; Run turns `destructive` when it changes or removes existing data or schema (`UPDATE` included). One change's statements are one `execute` in a transaction.

## SQL editor

- **No gutter run glyphs**: the statement's inline group sits in injected text after its terminator, so typing and wrap carry it. No custom editor right-click menu. Monaco keeps ⌘I except after a statement's failed run (**Fix with AI**).
- **AI rewrites land in the editor, never in a diff popup**; the prompt's send is a ghost button, never a `Kbd` (it read as disabled).
- A write's result is its affected-row count, never an empty table; a zero-row result keeps its header.

## Schema definition lists

- **Absent operations are hidden, never disabled** ([dialects.md](../../rules/dialects.md) → Never offer what the dialect cannot do); a disabled Add says why on the page (`createBlocked`), never only in a tooltip.
- **A gate matches the statement that will run, item shape included**; never duplicate the database's "can it" check client-side.
- **What the engine cannot `ALTER`, the section replaces** (`<object>/recreate.ts`), and only the submit button says so (`Inspector`'s `warning` prop), on every path that is not a plain in-place `ALTER`; where two apply, the rarer and more destructive wins.
- `table-fixed` with fractional widths (auto layout shifts between sections and the skeleton; rem widths starve in narrow panes).
- **Schema is a form field**, locked once the object exists; a foreign key's referenced schema is its own field (deriving it silently repoints the key).
- Cross-section links (`?open=`, `?create=`) are consumed on open, so they never replay. A row key is a JSON tuple, never a joined string (identifiers hold dots). The open timer depends on whether the row exists, never the row object (it would restart forever).
- Inspectors are keyed by the page's `session` counter (the seed panel's by column id), or state leaks between items; the drawer shell sits above that key ([gotchas.md](gotchas.md)).
- **Dropping is the list's verb, never the form's**. ⌘⏎ saves, inside Monaco too.
- **Code objects are forms, never a `CREATE` editor**: only the body is SQL; dialect options come from `capabilities.ts`, never engine branches; a row the form cannot rebuild opens read-only. A key's Type is read-only where `retypeKeyColumns` says so.

## Other surfaces

- **Settings**: Escape leaves, bound to the page, so Escape in a popup closes only the popup.
- **Ordered settings rows** (Providers): a motion `Reorder.Item` wraps each `SettingsRow` and carries the grouped border (`border-b last:border-b-0`), since the wrapper makes every row its own last child; the drag handle is an action beside the switch, and **Move up**/**Move down** in the row menu are the keyboard path.
- **An agent's write approval** gives `Decline` initial focus, so a stray Enter never commits. Replacing the MCP token confirms (nothing undoes it).
- **Schema visualizer**: views and generated columns are read-only (restating drops the expression); edits are drafts until Apply, and the review is a queued drop's only confirmation. A pointer frame re-renders only the cards and edges it touches (hundreds of tables).
- **Query logger**: status dots colour only error and pending (green competes with the SQL); values are length-capped before highlighting; the active tab is state keyed to the query id, never a `key` on the `Tabs` root (it holds the virtualized list).
- **Auth**: email sign-in is a code, never a password. Passkeys get no entry on the form (with no account a prompt offers stale credentials). Backup codes show only on enabling 2FA, since they replace the old ones at once.
- **`MeshBackground` is auth-only** (one WebGL context each). Paper shaders parse no oklch, so a shader takes no theme colour. Cap `minPixelRatio` and `maxPixelCount`; full DPR janks.
- **App icon**: one hand-drawn image; the generator (`monorepo.md` → Dev commands) derives the rest. macOS ships it with every Icon Composer effect off (baked in, they would double). Pages and emails show the blue `logo.png` (the light plate dissolves into white).
- A pending invitation opens a plain `Dialog`, never an `AlertDialog` (closing means "decide later"). Leave is disabled for a shared workspace's last owner.

## Websites

- `apps/main`: the hero is an `inert` copy of the workspace from the app's kit, updated whenever the app's chrome changes.
- The navbar is opaque, never glass (it tints and smears). **Sign in is `ghost`**, whose `[a]:text-foreground` beats hard rule 7. No release bar, never a placeholder, past `RELEASE_BAR_WAIT_MS`.
- The root clips with `overflow-x-clip`, never `overflow-x-hidden` (it makes a scroll container and unsticks the navbar).
- Copy follows its source: the agents dialog copies `modules/mcp/approval-dialog.tsx`; CLI claims follow `docs/cli/overview.mdx`; Security follows `docs/connections/security.mdx` and never says passwords stay local by default (a new connection defaults to Full sync).
- A row's destructive action is `ConfirmAction`, never a copied `AlertDialog`. Every 404 renders at the root (`notFoundMode: 'root'`).
- `apps/docs`: the narrow sticky bar must be a direct child of the `@container` panel, or its wrapper ends the sticky range.
- Search matches paint through the CSS highlight API, never by rewriting text. Prose styles only bare `p` and `a`, never `data-slot` elements.
- **Links show the pointer cursor** (the exception to hard rule 3): one unlayered `a[href]` rule beats the kit's layered `cursor-default`.
- `apps/share`: read-only; the grid is `@tamery/table`'s `Grid`. The account action streams in with no fallback, so it never blocks or shifts the page.
- Hovering a header never preloads a sort (it would query the owner's database). Shares change only in the app; **Share** needs Full sync.
