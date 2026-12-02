# Native macOS patterns

## Principles

- **The target is the whole surface, not the glyph.**
- **Anticipate the pointer, not the click**: warm committed work when intent shows; hover only reveals, never navigates, selects, saves or opens a window.

## Window chrome

- Window blur dims chrome with no transition (AppKit snaps). A control sits at the edge of what it acts on; a context menu opens at the pointer.
- **Boot shell** (`apps/app/src/shell.tsx`, one per router layout): hook-free and Node-safe; classes shared with live chrome come from exported consts; repeated chrome is keyed by data attribute, never id. `boot.ts` reads raw localStorage, never imports seitu (render-blocking) or retypes a key or default. `[data-shell]` rules stay unlayered (inside `@layer base` a `display:none` loses to a utility). Check the pre-JS paint on a build, never dev.

## Controls

- **Controls have no border** (a transparent slot, so focus never shifts layout); focus is `focus-ring`, invalid `invalid-ring`, never a call-site `ring-*` or `border-destructive`.
- **Disabled = `opacity-50` + no pointer events on the whole control**; a composite reads it off its input (`has-[input:disabled]:`), or a locked picker looks live.
- A menu trigger takes no tooltip. A button acts or opens a menu, never `+` plus caret.
- **Icon-only buttons are `IconButton`/`CopyIconButton`**, never a hand-built `Tooltip` around a `Button`. Hugeicons only, `strokeWidth={2}`. A toggle's glyph names its state, never a latched fill.
- **Shortcuts render through `ShortcutKbd` by id** as the `Tooltip`'s `shortcut` prop, never a hand-built `Kbd` or in a label (⌘-hold reads the prop), none while disabled.
- **Nav fires on mousedown** (`~/components/link.tsx` or `pressNavProps`, never router `Link`); menu items activate on click.
- Rich tooltip content is an `openOnHover` `Popover`. The first-tooltip delay lives only on `TooltipProvider`.
- **Column facts read as SQL clauses** (`PRIMARY KEY`, `REFERENCES users(id)`), except `NULLABLE` (a bare `NULL` reads as a value).
- A command, file or name in prose is `InlineCode`, never a `font-mono` span.
- **A secret is masked unless revealed or edited**; an idle multi-line one is a one-line password input (a masked textarea shows partial lines).
- A one-of-few choice is a flat `Select`; `Tabs` only switch panels; a toggle is an `OptionField`; checkboxes select rows.
- **A server-rendered page awaits only what its header needs**: the table is its own Suspense boundary, never a page-level skeleton.

## Keyboard and focus

- A grid never grabs focus on mount; opening a table focuses it via `focusGridWhenReady`.
- **⌘. opens the focused thing's menu** (`aria-activedescendant`, else a dispatched `contextmenu`), so right-click actions need no hotkeys of their own.
- **A search field moving a highlight over a list is a combobox** (`role`, `aria-expanded`, `aria-controls`, `aria-activedescendant`), or screen readers announce nothing.
- Page keys bind on a focused `tabIndex={-1}` root, which runs before a control's keydown, so ⌘↩ never toggles a switch. Focus never falls to `body`.

## Popups and menus

- Context menus are always `AppContextMenu`, destructive item last after a separator. Each action item's `icon` needs an `sfSymbols` entry, or the native menu shows none; one newer than the running macOS renders empty.
- A row menu acts only on its row. **Open in New Window**'s target must exist before the window opens.
- The ⋯ (`AppMenuButton`) is always visible (except Navigator rows; an empty menu only holds its space), trailing, and its items also open on right-click. A row's fill follows the states that reveal its actions, never the button's hover.
- Only `Select` and `Combobox` popups match the anchor width.
- **A popup listing database objects never renders them all**: cap the matches (`Combobox` `limit`, `SearchSelectField`, or cmdk `shouldFilter={false}` plus slicing).
- **Command popups**: state is rows in the one `CommandList`; a picker lives in the same popover; a hover-only ✕ is never the only way out. Name lists search by label substring, never cmdk's fuzzy score. A pick-many list is a flat `Command`, never checkboxes. In a padded `Dialog` a `Command` is `variant="dialog"`: the host pads, rows align with the title; in `PopoverContent padding="none"` the kit's `p-1` stays.
- A hidden control still holds its space; a hover-revealed one never moves out from under the pointer.

## Messages, alerts, and status

- **An `Alert` reports what already happened.** A pending action's consequence lives on the action (`warning`/`destructive`, the real verb); a confirmation dialog only for an action with no undo and no draft.
- **Failures are inline, never a toast**: an inline `Alert` in forms, DDL and the chat; a rejected cell value keeps its editor open; a refused action shakes ([motion.md](motion.md)). Session expiry still toasts.
- **A failure alert is help, not an alarm** (`variant="error"`): plain cause first, raw error behind a disclosure, remedies as buttons; Explain with AI sends only redacted values.
- A pane error's title names what failed; the database's message sits in a masked card. A table's remedy is **Ask AI**, never Retry. A value the app could only guess stays blank.
- **An action the context or role forbids is disabled with its reason in a tooltip** (`focusableWhenDisabled`: a native disabled button fires no pointer events). A plan gate stays enabled and opens the upsell.
- Empty states are kit `Empty` plus only a way back to work; on the translucent canvas use `IconEmpty variant="elevated"`.
- Counters are a `Skeleton` until known, never a premature `0`.

## Forms

- **One form per thing**: editing opens the filled-in creation form, never a second form or dialog; a form grows from its fields' values, never a mode switch.
- **Forms are `useAppForm` + kit `Form`**, never `useState`s or a raw `<form>` (browser bubbles preempt the house errors).
- Validation is one `z.custom<Draft>().and(z.object({ …checked fields }))` on `onChange` **and** `onMount`, refinements passing `whenValid` (`~/lib/form`); never `onSubmit` alone (marks vanish and the next press is refused).
- **Save is disabled by "nothing changed", never by "not valid"**; a form with no object behind it has always changed. `changed` compares against the opening draft, never the row (the seed normalizes, so an untouched form would read as changed).
- `onSubmit` calls `mutate`, never `mutateAsync`: `onSuccess` owns invalidation, the toast and closing.
- **A field error takes no vertical space and never names a user value** (its portalled tooltip escapes `data-mask`).
- A file path is a typed input storing a `~`-relative path; a web file input gives no path and hides dotfolders.
- **Leaving Edit with unsaved changes asks first** (router blocker + `AlertDialog`); never veto `beforeunload` (in Electron it silently cancels closing).
- **A paste fills only what it names** and keeps typed values, unless it names another target, replacing the old one; changing the Engine clears the same way, so a token never follows to another host. A value no row shows is never saved.
- Agent setup shows secrets masked and copies them real; never claim "connected" from a client merely seen once.

## Panes

- Splits are the kit `Resizable*` ([gotchas.md](gotchas.md)): pixel sizes, exactly one unsized pane per group, state in seitu values.
- **A width is a habit, not a property of the database**: pane sizes are global (the runner's results height is per tab).

## Navigator and tabs

- **32px chrome strips** take `icon-xs` buttons; full-height items `h-full`.
- **Tab strip**: ✕ overlays the label on hover; contextual controls stay mounted and `disabled`; active is surface and colour, never weight (it re-measures the tab); one Tab stop.
- **The sidebar holds no action icons** (except a row's hover actions): an action lives on the surface it changes, the title bar only what applies everywhere.
- Status marks mark only the non-default state, with a kit `Tooltip`, never a native `title`. A connection's label rides beside its name wherever connections are listed flat (two often share a name).

## Lists and tables

- **Labels align by text, not by block**: a heading takes the rows' inset from `smallItemInsetClassName`, never a copied padding.
- **A header click cycles sort** asc → desc → off, ⇧ adding a level, so a stray click never wipes a multi-level sort. Header controls, portalled menus and a press closing a cell edit never sort; a popover over the header is table-level (the header's handlers would take its events).
- **A cell edit commits like a Finder rename**: clicking elsewhere applies, leaving the window does not. A well-formed foreign key applies (the engine judges it). **Default** only where the engine can write DEFAULT in an UPDATE.
- **Edits and new rows are drafts**, saved in one transaction, reviewed in one drawer whose discards are always visible (keyboard users cannot reach hover-revealed ones).
- **`GridBar` holds pending and selection actions, never the toolbar**, whose filter field would shift. Summary stats are plain `tabular-nums`, never `NumberFlow` (they change on every arrow press); integer sums use `BigInt` (drivers return `bigint` as text and `Number` rounds past 2⁵³).
- **References peek, never navigate** ([gotchas.md](gotchas.md) → Platform).
- A document's identity label is its primary key, else its first unique constraint, never a guessed name column.

## Chat

- **A chat is a tab, never a side pane**; switching or starting one aborts nothing, only stop does.
- **Typing anywhere in a chat goes to its composer** unless a field, editor, grid or popup owns the key. The composer stays the same element when the first message moves it, keeping draft and focus.
- A silent recording is never sent (the model invents words for silence).
- **Mentions**: the composer highlight widens with `ring-2`, never padding (it shifts off the text); a sent chip has no vertical padding and hovers by fill (the clamped bubble clips ring and shadow).
- **Model picker**: a fixed list height, never a cap (it opens upward; resizing moves the search under the caret). Option facts are one-line rows; help is a tooltip.
- **Assistant turns render every part**. Statements, approvals, notes and subagents never fold (folded, the model re-typed them as Markdown tables).
- **Streaming has no text animation** ([gotchas.md](gotchas.md) → Code rendering).
- A reasoning part with no text renders nothing (Anthropic sends signature-only parts).
- The first-token wait tracks the request (`submitted || streaming`), never "the last turn is unanswered" (a turn failing before its first chunk stores nothing).
- The chat suspends on its collections (`useLiveSuspenseQuery`), never `useLiveQuery` plus a ready gate: zero rows is ambiguous until sync lands.
- Messages to a working subagent always queue (stopping would fail its report).
- **Every statement is one `StatementCard`** on the level-3 `ToolCard` (level 2 vanishes on the transcript), naming connection `/ database`. An error is a destructive icon plus full-ink text, never red mono (it melts into the SQL).
- **A pending change is the same card** with Decline and Run, replacing any confirmation dialog; Run turns `destructive` when it changes or removes existing data or schema (`UPDATE` included). One change's statements are one `execute` in a transaction.

## SQL editor

- **No gutter run glyphs**: a statement's run group is injected text after its terminator. No custom editor right-click menu. Monaco keeps ⌘I except after a statement's failed run (**Fix with AI**).
- **AI rewrites land in the editor, never in a diff popup**; the prompt's send is a ghost button, never a `Kbd` (it read as disabled).
- A write's result is its affected-row count, never an empty table; a zero-row result keeps its header.

## Schema definition lists

- **Absent operations are hidden, never disabled** ([dialects.md](../../rules/dialects.md) → Never offer what the dialect cannot do); a disabled Add says why on the page (`createBlocked`), never only in a tooltip.
- **A gate matches the statement that will run, item shape included**; never duplicate the database's "can it" check client-side.
- **What the engine cannot `ALTER`, the section replaces**, and only the submit button says so (`Inspector`'s `warning` prop), on every path but a plain in-place `ALTER`; where two apply, the rarer, more destructive wins.
- `table-fixed` with fractional widths (auto layout shifts between sections and the skeleton; rem widths starve in narrow panes).
- **Schema is a form field**, locked once the object exists; a foreign key's referenced schema is its own field (deriving it silently repoints the key).
- Cross-section links (`?open=`, `?create=`) are consumed on open, so they never replay. A row key is a JSON tuple, never a joined string (identifiers hold dots).
- Inspectors are keyed by the page's `session` counter, or state leaks between items; the drawer shell sits above that key ([gotchas.md](gotchas.md)).
- **Dropping is the list's verb, never the form's**. ⌘⏎ saves, inside Monaco too.
- **Code objects are forms, never a `CREATE` editor**: only the body is SQL; a row the form cannot rebuild opens read-only.

## Other surfaces

- **An agent's write approval** gives `Decline` initial focus, so a stray Enter never commits. Replacing the MCP token confirms (nothing undoes it).
- **Schema visualizer**: views and generated columns are read-only (restating drops the expression); the Apply review is a queued drop's only confirmation.
- **Auth**: email sign-in is a code, never a password. Passkeys get no entry on the form (with no account a prompt offers stale credentials). Backup codes show only on enabling 2FA (they replace the old ones at once).
- **`MeshBackground` is auth-only** (one WebGL context each); Paper shaders parse no oklch, so no theme colour.
- **App icon**: one hand-drawn image, the rest generated (`monorepo.md` → Dev commands); Icon Composer effects stay off (baked in, they would double).
- A pending invitation opens a plain `Dialog`, never an `AlertDialog` (closing means "decide later").

## Websites

- `apps/main`'s hero is an `inert` copy of the workspace, updated whenever the app's chrome changes.
- The navbar is opaque, never glass (it tints and smears). **Sign in is `ghost`**, whose `[a]:text-foreground` beats hard rule 7.
- The root clips with `overflow-x-clip`, never `overflow-x-hidden` (it makes a scroll container and unsticks the navbar).
- Copy follows its source (`modules/mcp/approval-dialog.tsx`, `docs/cli/overview.mdx`, `docs/connections/security.mdx`); never say passwords stay local by default (a new connection defaults to Full sync).
- **Links show the pointer cursor** (the exception to hard rule 3): one unlayered `a[href]` rule beats the kit's layered `cursor-default`.
- `apps/share`: read-only. Hovering a header never preloads a sort (it would query the owner's database). Shares change only in the app; **Share** needs Full sync.
