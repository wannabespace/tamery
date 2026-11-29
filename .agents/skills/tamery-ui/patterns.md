# Native macOS patterns

## Window chrome

- Window blur dims chrome through tokens with no transition (AppKit snaps).
- `body` is `overscroll-none`; inner scrollers keep native bounce.
- The window is inset: a control sits at the edge of what it acts on, a context menu opens at the pointer.
- Nothing branded sits under the traffic lights.
- **Minimum window size**: `MIN_WINDOW_WIDTH`/`MIN_WINDOW_HEIGHT` are the one source for Electron's clamp and the `window-too-small` cover (zoom and the web build have no clamp). Detect with a module-level seitu media query, never a resize listener.
- **Boot shell** (`apps/app/src/shell.tsx`, one per router layout): hook-free and Node-safe; classes shared with live chrome come from exported consts, never copies; repeated chrome is keyed by data attribute, never id. Workspace panels draw into `data-shell-left`/`-right`/`-bottom` placeholders sized from `shell-layout`, which the workspace layout writes. `boot.ts` reads raw localStorage, never imports seitu (render-blocking) and never retypes a key or default. `[data-shell]` rules stay unlayered: inside `@layer base` a `display:none` loses to a utility. Dev cannot show the pre-JS paint; check timing on a build.
- **Typeable shell**: an unsent `/chat` gets a live composer in the shell (`composer-stand-in.tsx`). The hand-off reads the live shell textarea until something takes it, since the composer can mount before the shell goes. Shown only when the chat has no draft.

## Controls

- **Control family** (kit): no border (a transparent slot, so focus never shifts layout); hover is `bg-accent` ([colors.md](colors.md)); focus `focus-ring` and invalid `invalid-ring` — never a control's own `ring-*` pair or a `border-destructive` under the ring. The focus ring snaps on, only fades out, and is always accent.
- **Disabled = `opacity-50` + no pointer events on the whole visible control**; a composite reads it off its input (`has-[input:disabled]:`), or a locked picker looks live.
- A trigger that opens a menu takes no tooltip. A button acts or opens a menu, never `+` plus caret.
- **No bare interactive icons** (SKILL.md hard rule 5): `ghost-muted` buttons (`ghost-destructive` rests muted, red only on hover); upgrade bare ones when touching a file. Icon-only buttons are `IconButton` or `CopyIconButton`, never a hand-built `Tooltip` around a `Button`.
- Icons are Hugeicons only, `strokeWidth={2}`; a glyph that flips with state is one icon with a ternary.
- **Shortcuts render through `ShortcutKbd` by id**, never a hand-built `Kbd` or a unicode key (⌫ is the kit's glyph, never a trash can). Order ⌃⌥⇧⌘ (⇧⌘E); off macOS parts join with `+` (Ctrl+P). A `Kbd` takes no size at the call site and never a background. **A button never draws its shortcut in its label**; the hint lives in its tooltip (search fields keep their ⌘F hint). A key drawn as a physical key is `Kbd variant="keycap"`.
- **Holding ⌘ shows each control's shortcut glyph** (SKILL.md hard rule 13): pass the `Kbd` as the `Tooltip`'s `shortcut` prop, never inside `TooltipContent`, and nothing while disabled or where the key does not fire. Hints that meet take different `side`s; a hover-only control adds `data-popup-open:opacity-100`; a text button with a shortcut gets a tooltip for it.
- **Nav fires on mousedown** (`~/components/link.tsx` or `pressNavProps`, never router `Link`); menu items activate on click.
- Tooltips never nest triggers; multi-node content is one block child (`TooltipContent` is `inline-flex`); rich content is an `openOnHover` `Popover`, never a tooltip. The 600ms first-tooltip delay lives only on `TooltipProvider`; hover popovers take `delay={600}`.
- **Column facts read as SQL clauses** (`PRIMARY KEY`, `REFERENCES users(id)`, `DEFAULT now()`), never paraphrases or constraint names; the exception is `NULLABLE`, since a bare `NULL` reads as a value.
- A `link` button owns its padding (never `px-0!`). A lone text action under prose is `link-muted`.
- **A command, file or name in a sentence is `InlineCode`**, never a bare `font-mono` span; inside a flex container the sentence is one span.
- **A secret is masked unless revealed or being edited.** An idle multi-line secret is a read-only one-line password input where a paste replaces the whole key (a password input drops line breaks; a masked textarea shows partial lines).
- **Leaving Edit with unsaved changes asks first** (router blocker + `AlertDialog`), ignoring the save's own navigation; never veto `beforeunload`, which in Electron cancels closing the window silently. Create and unlock forms don't ask.
- Rows repeating a label inside a nested card take an `aria-label` naming their group (`SSH host`).
- **A one-of-few choice in a form is a flat `Select`.** `Tabs` only switch panels; never outline buttons with one filled.
- **A control that submits itself shows its own pending state**: a muted, out-of-flow `Spinner`, held through the navigation that follows.
- **A server-rendered data page awaits only what its header needs**: the table is its own Suspense boundary and a header line fed by the slow read gets an exact-height skeleton; never a page-level skeleton. A re-sort keeps the page, the skeleton covering the grid only after 150ms.
- **A nav link's active state follows the pending location.** The page fades to the route spinner only after 150ms and only when the pathname changes, never on an invalidate or search-param change; the router's pending component never shows.

## Popups and menus

- Context menus are always `AppContextMenu`; the destructive item goes last, after a separator. Every action item has an `icon` with an `sfSymbols` entry, or the native menu shows none; a symbol newer than the running macOS typechecks but renders empty. Option-like leaf lists stay icon-less. A function `items` resolves on open, on web and native.
- **Open in New Window** leads any row menu standing for a route; the target must exist before the window opens. Secondary windows open offset and never restore maximized.
- Popups keep the kit's density and radius; `PopoverContent` padding goes through its `padding` prop.
- Popovers stay 8px off the window edge and never outgrow it; a tall one's scrolling body is a `min-h-0` flex child. Only `Select` and `Combobox` match the anchor width (a menu row outgrows its trigger). `CommandInput` only from ~8 items; hide a sole group heading.
- **A popup listing a database's objects never renders them all**: cap at the first matches (`Combobox` `limit`, `SearchSelectField` in forms, or cmdk `shouldFilter={false}` plus slicing); a checklist ends with "Search to see N more".
- **Command popups**: state is rows in the one `CommandList`; the row is the button; a picker lives in the same popover, never a child popover; a hover-only ✕ is never the only way out; a nested trailing control `stopPropagation`s on `onPointerDown` *and* `onClick` (cmdk selects on click).
- A hidden control still holds its space; a hover-revealed one never moves out from under the pointer.
- **Dashboard rows are one ↑/↓ list**, entered with ↓; a focused row takes an inset ring (the card clips an outer one). A row whose link is loading pulses with a spinner, never looks normal while ignoring clicks.
- The ⋯ (`AppMenuButton`) is always visible except in Navigator rows. A row's fill follows the states that reveal its actions, never the button's own hover. Anything with a ⋯ opens the same items on right-click.

## Lists and tables

- A page list's search gets its own full-width row.
- **Labels align by text, not by block**: a heading takes the rows' inset from the kit const (`smallItemInsetClassName`), never a copied padding; a heading button (`variant="heading"`) is shaped like its rows.
- Data grid: ghost cell controls; **a hairline grid, no zebra**; skeleton bars never use `Math.random`.
- **Cells read as sans**; only the editor's JSON/XML view is Monaco. One context menu serves every cell, resolved from the cursor the right-click placed.
- **One column resize grip**: `ColumnResizeHandle` is the only resizer.
- **Header = property row**: one line with a kind glyph, DDL clauses in its tooltip. The resize grip ends at header height ([gotchas.md](gotchas.md)). **A header click cycles sort** asc → desc → off: it replaces the sort on an unsorted column (⇧ adds a level) and cycles a sorted one in place, so a stray click never wipes a multi-level sort. A press past a few px reorders; header controls, portalled menus and a press closing a cell edit never sort.
- **Values render by type**: booleans a `Checkbox`, never a text editor; enum hue on the dot only; overflowing tags fade with a mask, never a measured `+N`; numbers and dates left-aligned; a time in another offset shows the stored text first, the viewer's time muted after.
- **Editing is a level-3 card covering the cell.** No calendar for dates; an enum list is as wide as its longest value (values share long prefixes); a foreign key searches the referenced table server-side and Enter on no match saves what was typed. A nullable column always ends with **Set null**. The edit's text lives in the cursor store, so it survives scrolling out.
- **An edit commits like a Finder rename**: clicking elsewhere applies, leaving the window does not. A rejected value keeps the card open with an inline message, never a toast; on the foreign-key card a well-formed key applies (the engine judges the constraint) and malformed text stays as a search. **Default** only where the engine can write DEFAULT in an UPDATE. Keys: `docs/features/table-browser.mdx`.
- **Cell blocks are spreadsheet selections**: TSV copy and paste, one value fills a block, rejected pastes counted in one toast.
- **The bottom dock (`GridBar`) holds pending and selection actions, never the toolbar**, whose filter field would shift. Order: summary, Export, Delete, Review, Save (primary last). Export lives only here. Every export menu asks row count (when there is one to pick), then format, then **Download** or **Copy**. Summary stats are plain `tabular-nums`, never `NumberFlow` (they change on every arrow press); a large stat shortens with the exact value on hover; integer sums use `BigInt` (drivers return `bigint` as text and `Number` rounds past 2⁵³).
- **JSON quick look** is cell-owned; moving the cursor or editing clears it.
- **Pinned columns** never move on a drag. **Distinct Values** is a table-level popover, never inside the header, whose drag and menu handlers would take its events. **Show Labels**: key first, label muted after, never a chip; the label takes at most two thirds of the cell; its default column comes only from a short list of conventional names.
- **The pinned leading column holds only the row checkbox**, on tables with a `rowIdentity`; identical rows share one key, so counts count rows, not keys. Scroll padding spans the gutter and pinned columns.
- **References peek, never navigate** ([gotchas.md](gotchas.md)): one peek per grid, closed on scroll; ↗/↙ always visible; crumbs instead of a Back button; Escape pops a hop before closing; hops swap with an instant exit, never a cross-fade; read-only, and leaving for a tab is only **Open in Table**.
- A connection this device cannot query opens to the pane empty state with its reason and Back, never the error page. Missing secrets or server details open the connection's own form in place, never a separate credentials screen.
- Empty states are kit `Empty` with nothing added; the only additions lead straight back to work ("Fix with AI" under a failed statement, recent tables in a connection's empty pane). A popover list's empty state is `CommandEmpty`, no tile.
- A pane **error**'s title names what failed ("Couldn’t load `users`", never "Query failed"); the database's message sits in a masked card under it, never a guessed hint above it. A table's remedy is **Ask AI**, never Retry (refresh is the tab bar's). A fixable error opens in place with its remedies as buttons. A value the app could only guess stays blank.
- **Editable value lists** are `EditableList`, never a hand-rolled stack: a drag reports its order once, on release; ids belong to the call site; `Add value` sits **under** the card, never as a row inside it.
- **Documents view is a `DataGrid` layout, never a second table**: only the body swaps. A document's identity label is its primary key, else its first unique constraint, never a guessed name column. The toggle's glyph names the target view, never a latched fill.
- **Foreign-key filters** compile to `IN (SELECT …)`; Copy-as-code hides the ORM formats while one is active.
- **Toolbar counters**: the count sits on the control that acts on it, a `Skeleton` until known (never a premature `0`); spent state is `disabled:opacity-100`, never a span swap. Invalidate by query-key prefix.
- **Review changes is one drawer** (`core/drafts/review-drawer.tsx`) for cell and diagram drafts. Discards are always visible, never hover-revealed (keyboard users cannot reach them). No SQL preview for cell drafts. A failed save's message sits once per row card (a row saves as one statement) and clears when any change in that row is discarded.
- A truncated value over a row link is its own `tabIndex={-1}` link as tooltip trigger, never a `pointer-events-auto` span (a dead spot).

## Navigator and tabs

- **32px chrome strips**: `icon-xs` buttons, never an added `size-*`; full-height items `h-full`, never `h-8`.
- **Tab strip**: tabs shrink together like Chrome's to a minimum, then the strip scrolls; type shows by icon alone; labels disambiguate only when needed. ✕ overlays the label's end on hover, never reserving space. Contextual controls stay mounted and `disabled`. Active state is surface and colour only, never weight (it re-measures the tab). One Tab stop; a tab scrolls into view only when activated or focused.
- Pane-edge strips are `TabsList variant="bar"`, never segmented pills.
- Only a tab renames in place (double-click, never resizing it). **Rename from a row's menu opens a dialog.**
- **The sidebar holds no action icons**: an action lives on the surface it changes (new tab → the strip's `+`; a pane toggle → the tab bar's trailing cell; the title bar only what applies everywhere). The exception is a row's hover actions on the list it heads. **A row's ⋯ is always its trailing control.**
- **The Navigator's title is its section switcher**, hugging its label so its tooltip stays by the text; its menu shows no icons or checkmark. The name rolls on a switch (motion.md → Rotating or swapping one line of text).
- **Create rows sit under the title**; empty states and list tails never repeat them. New chat reuses the blank chat like ⌘L and always ends with focus in the composer.
- **Search takes the title's place, never a row of its own. Focus never reveals it; typing does**: the hidden field stays mounted and focused as the keyboard home. Escape clears, then hides; blur hides it while empty. The placeholder names the section and is its label.
- Group headers are plain `SidebarGroupLabel` in every section, never small uppercase or section-specific type. A new section is a menu row; no segmented control or floating element in the sidebar. **A menu with a single item is just a button with an extra click.**
- Rows carry no open-tab marker; the tab strip is never filtered by section.
- **What's new is one Navigator card**, never a banner or dialog; its stretched `ItemLink` keeps dismiss a sibling instead of nesting it in an anchor.
- **The Navigator is the keyboard's home**: an Escape no surface consumed lands in its search (`navigator/keyboard.ts`), so every surface's Escape steps must consume the key. ↑/↓ move a highlight that starts on the active tab's row (the first match while searching); Enter clicks it, ⌘. right-clicks it. ←/→ walk the tree like Finder's list view, only when the caret is at that edge of the text. Opening a table focuses its grid (`focusGridWhenReady`); a grid never grabs focus on mount. Escape in the grid first shrinks a cell block to the cursor. Ladder: filter → grid → Navigator.
- **⌘. opens the menu of whatever has focus** (via `aria-activedescendant`, else a dispatched `contextmenu`), so right-click actions need no hotkeys of their own.
- A menu action that swaps out its own trigger passes `finalFocus`, or base-ui's fallback steals focus.
- **A search field moving a highlight over a list is a combobox** (`role`, `aria-expanded`, `aria-controls` over every reachable row, `aria-activedescendant`), or screen readers announce nothing.
- An empty open schema shows one muted "No tables" line, no icon or button; search hides empty schemas.
- **An empty Navigator section is `IconEmpty variant="elevated"`**, never a bare line; the default tile reads as a dead patch on the translucent canvas.
- **One form per schema object**, whether it runs now or drafts; a failure is an inline `Alert`, never a toast. New table is the schema row's hover `+`, never a table row's menu (it acts on that table only); New view is the schema row's menu; Add column is also a ghost `+` in the table tab's trailing header cell; Duplicate Row is on the cell menu; Add row and Add column live in the toolbar's `+` menu, never ⋯, with the `LayoutThree*` glyphs, never `Insert*`.
- **New rows are drafts**, never statements, saved by the same Save transaction.
- **The column form grows from its type, never a mode switch** (an enum's value list *is* the type). References only where the engine creates foreign keys; a key's Type is read-only where `retypeKeyColumns` says so.
- **One form per thing**: editing opens the filled-in creation page, never a second form or dialog, hiding create-only and fixed-once-saved settings.
- Navigator and definitions icons are muted, never primary.
- **Navigator status marks** mark only the non-default state, inline after the name with a kit `Tooltip`, never a native `title`.
- **A connection's label rides beside its name** wherever connections are listed flat (two connections often share a name).
- The workspace menu never lists connections or resources. Gated actions stay enabled and open the upsell modal: the modal is the gate, never a greyed item.
- **The upsell modal is a plain dialog**: no perks, gradient, glow, hero tile or footnote. A count limit says what the limit is and how to free a place.

## Messages, alerts, and status

- Alerts have one density; a call site's own padding, radius, size or tint is a missing variant.
- **An `Alert` reports what already happened.** A pending action's consequence lives on the action (`warning` or `destructive`, the real verb, a tooltip), never an alert or a confirmation dialog; a confirmation is only for an action with no undo and no draft.
- **An action the context cannot satisfy is disabled with its reason in a tooltip**, keeping `focusableWhenDisabled` (a native disabled button fires no pointer events).
- The global banner reports slow and broken connections, worded about the response, never "connecting"; a page that only spins is the bug.
- Server banners use the last response (localStorage) as `placeholderData`, so they are up on first paint.
- **Tab-wide shortcuts bind app-wide** (`useHotkeys`, `ignoreInputs`, no `target`): a `target` binding goes deaf when the focused control unmounts.
- **The `Toaster` portals to `document.body`**: `#root` is `isolate`, so nothing inside it paints over body portals; its `z-60` sits under the window-too-small cover.

## Filter field

Suggestion order is JSX order: the literal answer first, `Ask AI` last. Chips read as prose, never raw SQL, in a capped row. AI results report in the placeholder, never a toast or a list row. JSON browsing writes the dotted path into the input, so typed and browsed paths are one text. Quota exhaustion disables only `Ask AI`. Blur keeps the in-progress stage; only Escape steps back. A narrow pane wraps the actions, never squeezes the field.

## Panes

- Pane splits are the kit `Resizable*` over `motion-panels`, styled only in the kit wrapper ([gotchas.md](gotchas.md)): pixel sizes, exactly one unsized pane per group, controlled state in seitu values (bounds in `lib/constants.ts`).
- **A width is a habit, not a property of the database**: pane sizes are global (the runner's results height is per tab).
- A sized pane always drags by its edge; the separator only adds grip, keys and double-click, and takes no flow space. Seams that meet drag together and share hover feedback.
- Animation: [motion.md](motion.md).

## Chat

- **A chat is a tab, never a side pane.** ⌘L and New chat focus an open chat with no messages and no draft rather than stacking blank tabs. Unsent text is a per-chat draft. Chat rows have **no icon**; the trailing slot shows state, replaced by ⋯ on hover. No chat header: the tab is the header. Without a subscription New chat stays enabled and opens the upsell.
- **Typing anywhere in a chat goes to its composer** unless a field, editor, grid or popup owns the key.
- **Composer and transcript share `CHAT_COLUMN`** so their edges align. The composer has no focus state (it is always focused). Pickers take no tooltip (each says what it holds); composer menus open upward. Send is disabled while recording or transcribing; a silent recording is never sent, since the model invents words for silence.
- **Mentions**: the composer highlight is widened with `ring-2`, never padding (it shifts off the text). A sent mention chip has no vertical padding (a `button` is inline-block and would grow the line); its hover fades its fill, never a ring or shadow (the clamped bubble clips them), an underline or `bg-accent` (the bubble's fill).
- `!` in an empty composer swaps to Monaco (`SqlComposer`), keeping the message box's keys.
- The model's next-message guess is the empty composer's placeholder; Tab takes it as editable text, never sends it.
- A vertical `Attachment` never pairs with `sm`/`xs` (their media width beats `w-full`). A stored file loads when first on screen, never behind a load button.
- **An empty chat sits at the optical centre** (about 40% down), never exactly centred; never `tracking-tighter` (it cramps Geist). The heading asks and the placeholder teaches the syntax; never the same words.
- **Starters** are small hint buttons, never cards; shown only until the user has a chat on the resource, never in a subagent's chat. The composer stays the same element when the first message moves it, keeping draft and focus.
- **Model picker**: a fixed list height, never a cap (it opens upward, so a resizing list moves the search under the caret); every model listed under its provider, never a featured subset; substring search, never cmdk's fuzzy match.
- **Model options** are a submenu that always shows the highlighted model's, so rows carry no `→`. While its anchor is scrolled out it hides with `display` (it would slide to the window edge), never `invisible` (`visibility` rides a child's `transition-all`). It never takes focus on open; its keys bind in the capture phase so the slider never takes them.
- **A pick among a few ordered levels is a `steps` slider.** Its thumb's focus ring is plain ring classes, never `focus-ring`, whose `transition-none` makes the thumb jump while the fill glides.
- Until the user first runs or declines a change on the device, the approval card teaches that changes wait for Run unless Auto is on, never the empty chat.
- **Assistant turns render every part** (a text-only join loses tool work). Consecutive tool parts with no text between are one block (`toBlocks`).
- A Markdown table in the chat is the results grid in a `ToolCard`, so the chat has one kind of table. Outside the chat it wears the query result card; streamdown's `thead`/`tbody` are overridden (they bring a `bg-muted` header).
- **Turn actions** are a row under the turn, never a toolbar beside it. The user turn's row is absolutely placed in the gap (an in-flow hidden row doubles it). An answer interrupted before anything renders nothing. Only the latest answer's actions stay visible. A pressed rating is the `ghost` variant, persisted in metadata.
- **Legwork folds** (two or more reasoning or lookup parts become one `ChatDisclosure`). Statements, approvals, notes and subagents never fold (folded away, the model re-typed them as a Markdown table).
- Enter queues while the agent works; queued rows stay compact so they never push the transcript up. **Send now** and ⌘↩ stop the agent and send.
- **Streaming arrives word by word with no text animation** (`smoothStream()`; Streamdown's `animated` breaks streamed Markdown). Scrolling is the kit `MessageScroller`, never hand-rolled; its scrollbar never hides during autoscroll (it would blink).
- **The turn rail**: one pill per turn, never per message; every on-screen turn lights, never one "current" mark. It reads `useMessageScrollerVisibility`, never its own observers.
- **Answer Markdown takes app behaviour through `Response` slots passed by context**; a per-render `components` map remounts every block each chunk. App code never restyles the kit's clickable code span. A mentioned table peeks in place, never opens a tab.
- Code blocks cap and scroll, never a **Show N more lines** toggle. `mermaid` shows the plain code block until it parses.
- The chat list groups by date; row menu and hover ⋯ share one set of items.
- **Live progress is shimmering muted text, never spinners, and never reflows**: the answer ends in a 24px slot the actions row replaces, showing **Thinking** only while nothing else says work goes on (`showsProgress`). The first-token wait tracks the request (`submitted || streaming`), never "the last turn is unanswered" (a turn failing before its first chunk persists nothing). A live legwork run is always the fold, even with one step.
- Switching or starting a chat aborts nothing; only stop aborts.
- Stream failures are one inline destructive `Alert` with Retry above the composer, never truncated or a toast; session expiry still toasts and signs out.
- The chat suspends on its collections (`useLiveSuspenseQuery`), never `useLiveQuery` plus a ready gate: zero rows is ambiguous until sync lands (`api.md`).
- **One session hook (`use-chat-session.ts`) and one body (`ChatConversation`)** serve chat tabs and subagent views.
- **A subagent is a tool line opened in a drawer**, never a panel swap; its open button is `ChatDisclosure`'s `action`, never a second chevron. Messages to a working subagent always queue, never Send now (stopping would fail its report); the spawn sends the queue, and the subagent reports once it is empty, the whole exchange included.
- **Lookups read as a line, statements as a card.** A lookup shows its object as masked `InlineCode` and a muted summary, never raw JSON; opened, it draws the object as the app does elsewhere. `list_connections` and `explain` have their own glyphs, never the wrench. The chevron shows only when there is something to open.
- **Every statement is one `StatementCard`** on the level-3 `ToolCard` surface (level 2 vanishes on the transcript). The header names the connection and `/ database` (a name alone can read as a statement). An error is a destructive icon plus full-ink body text, never red mono, which melts into the SQL. Declined reads `Declined`, never `Failed`; a change aimed at another connection reads `Read-only`, never an error (its text is written for the model).
- **A pending change is the same card** with Decline and Run in its header, no footer; Run turns `destructive` when it changes or removes existing data or schema (`UPDATE` included). The card replaces any confirmation dialog.
- A schema note the agent saves is a foldable line, never a card or a decision in the chat; editing lives in Settings → Schema notes.
- A drafted change's card never claims a draft that is gone.
- One change's statements are one `execute` in a transaction, never several cards.
- **Continue** appears only on a step-capped or user-stopped answer (Stop flags the turn server-side, so it survives reload). A call left pending by a stopped turn reads `Not run`, never `Running`.
- **The agent's questions are answered in place** (`ask_user` → kit `Questionnaire`); every question ends with a free "Your own answer", never optional.
- **The `@` and `/` menu**: Chats join only once the query has a character, at most three, after the named rows. Commands act on the chat itself: no prompt templates and no command duplicating a composer picker (`/model` only opens it). The menu scrolls its highlight itself (cmdk scrolls only on its own keys). A connection's resource sits right after its name, never at the far edge. Focus never leaves the textarea; Escape dismisses for that text only.

## SQL editor

- Runner toolbar: **Run all** flips to **Stop**; the results toggle's state is its icon, never a latched fill; running or saving one statement belongs to the inline group, never the toolbar. **Commit** and **Rollback** show only while a transaction is open (their presence is the indicator, no badge); a failed transaction shows only a `warning` Rollback.
- **The command palette opens from a field centred in the title bar**, never an icon button.
- **Where queries run shows in the title bar** only inside a connection with more than one place to run; the name lives in its tooltip and menu, never in the bar.
- **Runs on** shows in the connection form only with more than one place; picking an unconnected machine connects it.
- **No gutter run glyphs.** The statement's inline group sits in injected text after its terminator, so typing and wrap carry it; hidden while text is selected or an AI card is open. **Fix with AI** (⌘I) appears only after the statement's last run failed; Monaco keeps ⌘I elsewhere. No custom editor right-click menu: statement actions live on its ⋯.
- **AI rewrites land in the editor, never in a diff popup.** The prompt's send is a ghost button, never a `Kbd` (it read as disabled); images by paste only.
- A write's result is its affected-row count as an empty state, never an empty table; a zero-row result keeps its header.
- History and Saved popups always show their `CommandInput`; clearing History is its last row, never a header button; saving lives on the toolbar, never in Saved.

## Query logger

- A log list, never cards: full-bleed rows, no hairlines, zebra, edge bar or status counters; hover and selection differ ([colors.md](colors.md)).
- Status dots colour only error and pending; green competes with the SQL.
- The detail opens **beside the list**, never a viewport-wide popover; one `CodeBlock` for the active tab only ([gotchas.md](gotchas.md)); no ✕ (re-click the row); a hairline seam, never a gutter; width 0 with nothing selected, driven off `selected`, never mirrored in state.
- Bodies are shiki, never Monaco, with no folding; line numbers via `lineNumbers`, never `select-none`; values length-capped before highlighting.
- The active tab is state keyed to the query id, never a `key` on the `Tabs` root, which holds the virtualized list.

## Code dialog

One modal, no sidebar, no Monaco: `Dialog variant="panel"` with no call-site padding. Code wraps (a masked scroller would cut lines). Formats a dialect lacks are hidden, not disabled.

A list row whose value is code never prints it inline; a code `IconButton` before its timestamp opens this dialog.

## Seed panel

- `Drawer size="sm"` is the drawer's pane density, carried by context; call sites never re-dial its parts. A drawer with Cancel still gets the corner ✕.
- Master–detail, never per-column dropdowns. The column list is a flat input-less `Command` with `disablePointerSelection` (hover never switches), never hand-rolled arrow handling.
- **Search matches the label by substring**, never cmdk's fuzzy score on the generator id.
- Preview samples live in state; sampling in render rerolls on every re-render.
- **The inspector is keyed by column id** and resets its state at the top, or state leaks between columns sharing a generator.
- **NULL mixing and the SQL expression are modifiers** in their own section, never list rows or header controls.
- No `Suspense` skeleton. The quota is muted text plus a `link`, never an alert or a chip.

## Schema definition lists

One generic `DefinitionsPage<T>` serves every section.

**Layout**

- **Absent operations are hidden, never disabled, with no "Tamery can't…" note** ([dialects.md](../../rules/dialects.md)). Add is `disabled` only until the target schema is known.
- **One header row holds every control**, wrapping right-aligned when narrow, never off the edge. The page writes no surface classes.
- **`table-fixed` with fractional widths; the one column carrying length takes the slack.** Auto layout shifts between sections and the skeleton; rem widths starve in narrow panes.
- **Identifiers are mono, chrome labels are not.** Exceptional kinds, state and advice (`warning`, with a why tooltip) are badges, never a column repeating a word; the common kind and engine defaults (`plainTypes`) show nothing. Sortable headers are `tabIndex={-1}`.
- Rows never animate ([motion.md](motion.md)). Empty wording tells "none" from "nothing matches".

**Keyboard**

The search field owns it: ↑/↓, Enter, Escape (clear, then blur), ⌘N, ⌘D (document-level, off under overlays). **The highlight paints only while the search field has focus.**

**Capability gating**

- **A gate matches the statement that will run, item shape included**; an operation the database cannot perform never reaches an enabled control.
- **What the engine cannot `ALTER`, the section replaces** (`<object>/recreate.ts`), and **only the submit button says so** (`Inspector`'s `warning` prop). **Every path that is not a plain in-place `ALTER` carries one**; where two apply, the rarer and more destructive wins.
- Notes on what a save will do are `FieldDescription`s beside the deciding field and never go blank. Never duplicate the database's "can it" check client-side.

**Inspector**

- One `Drawer size="sm"` width for every section; "view" is the same form, disabled.
- **`Inspector` is the whole shell; the body is titled `InspectorSection`s**, never a flat field list or a left prose rail. Order: General · target · options · read-only SQL.
- **Schema is a form field**, locked once the object exists; never create into another schema by re-filtering the list. A foreign key's referenced schema is its own field; deriving it silently repoints the key.
- **A picker whose arity another field fixes matches that arity.**
- A picker with no data yet says `Loading…`, never `Nothing found.`
- **Cross-section links** (`?open=<key>&schema=<name>`, `?create=<preset>`) are consumed when the drawer opens, so they never replay; the linked schema outranks the tab's. A row key is a JSON tuple, never a joined string (identifiers hold dots). The drawer opens on a short timer ([gotchas.md](gotchas.md)) whose effect depends on whether the row exists, never on the row object (it would restart forever).
- **A link is inline prose**, never a boxed note with a button.
- **A disabled Add says why on the page** (`createBlocked`, a muted line under the controls, never only a tooltip), linking the section that fixes it.
- Inspectors are keyed by the page's `session` counter; the drawer shell sits **above** that key ([gotchas.md](gotchas.md)).
- **Dropping is the list's verb, never the form's** (row menu and ⌘D, with a confirm). ⌘⏎ saves, inside Monaco too. DDL errors are an inline `Alert`, never a toast.
- **Code objects are forms, never a `CREATE` editor**: only the body is SQL; dialect options come from `capabilities.ts`, never engine branches; a row the form cannot rebuild opens read-only.

**Forms**

- **Inspector forms are `useAppForm`**, never `useState`s; derived values are named `const`s, never a helper returning a bag of booleans.
- **The call site writes label, options and prose, never the wiring**; re-assembling `Field` + `Label` + control is a review smell. A field that clears others passes `onValueChange` and calls `resetFields`.
- Forms are the kit `Form`, never a raw `<form>` (browser bubbles preempt the house errors); controls with no field wiring submit through `formContext`; a Save outside the form submits by `form=<id>`.
- Pick-one is `field.Select`, never a hand-wired `Select`; a choice writing several fields is a kit `Select` inside one `form.AppField`. A file **path** is a typed input whose desktop folder button opens the native dialog and stores a `~`-relative path; a web file input gives no path and hides dotfolders.
- Validation is one arktype schema on `onChange` **and** `onMount`, covering every field a save needs. **Never `onSubmit` alone**: the next press is refused before validation re-runs and every mark disappears.
- **Save is disabled by "nothing changed", never by "not valid"**; submit gates on `isSubmitting` alone. **A form with no object behind it has always changed.**
- **`changed` compares against the draft the form opened with**, never the row: the seed normalizes, so a re-derived diff arms the destructive label on an untouched form.
- The kit `Form` focuses the first refusing field; call sites wire nothing.
- **A field error never names a user value**: its portalled tooltip escapes `data-mask`.
- **A field error takes no vertical space and marks the wrong control from inside its box** (`FieldInvalidProvider`); call sites write no error element. Only the first mark peeks, since one tooltip opens at a time.
- A list marks at the fault's scale: a duplicate on its row, a list-level fault once beside the add button, never per row or on the section header.
- **The mark does not animate in.**
- Cascade resets use `setFieldValue(…, { dontUpdateMeta: true })`; TanStack Form marks a field touched on every set.
- `onSubmit` calls `mutate`, never `mutateAsync`: `onSuccess` owns invalidation, the toast and closing.
- **A toggle is an `OptionField`** ([gotchas.md](gotchas.md)), never a checkbox with a label; checkboxes select rows.
- **A page form is inset grouped cards** (System Settings): one card per subject; what a toggle reveals expands inside its card; choices are flat `Select` rows, never segmented controls; a `Switch` row toggles from anywhere through a stretched hit area, never by wrapping it in a label.
- **Form prose is footnotes under the card; placeholders are defaults** (else `e.g. …`). A colour picker starts with a "no colour" swatch, never clear-by-reclick. A free-text value with common picks is a flat combobox with None first and a create item, never inline autocomplete or hint chips.
- **A paste-first page** has one hero, the sticky pitch column: never a centred title, card, glow or demo behind it. Found databases appear below the secondary path, so their late arrival shifts nothing; a pick goes through the paste path.
- **Paste and drop work anywhere on the page** (no paste box or reveal button). A paste fills only what it names and keeps typed values, unless it names another target or kind of place, which replaces the old one; changing the Engine clears the same way, so a token never follows to another host. A value no row shows is never saved. Only the free main field parses a connection. One footnote names what is missing and every parser change; a silent fix reads as mangling.
- **A paste that parses nothing** shakes and rolls the headline to a refusal in a fixed box (a toast when the pitch is off-screen); a good paste rolls a confirmation without the shake.
- **Form ↔ alternative panel**: the new one rises in at once (motion.md), never a slide, overlap or awaited exit; the panel starts without a consent switch; Escape and Back step to the form first.
- **Agent setup reads as one terminal session**, never a stepper or separate snippets. Secrets show masked and copy real. Never claim "connected" from a client merely seen once.
- **Enter in a text field saves the form**: an outside Save is `type="submit"` with `form`; ⌘↩ calls `requestSubmit()`; a `focusableWhenDisabled` Save still blocks a second Enter. Page keys bind on a focused `tabIndex={-1}` root, which runs before a control's keydown, so ⌘↩ never toggles a switch. Focus never falls to `body`.
- **Save tests first** where saving something unreachable is legitimate; a failure relabels it to save anyway (`warning`); any edit resets the test. A pass is a dot before muted text, never a green icon with green text.
- **A failure alert is help, not an alarm** (`variant="error"`, only the icon red): the plain cause first, the raw error behind a disclosure, remedies as buttons, Explain with AI sending only redacted values; in flow, scrolled into view once, never docked over the fields.
- **Repeated field groups** are one `InspectorSection` per entry; single values stay `EditableList`.

## Other surfaces

- **Settings** is its own layout with its own boot shell, opened from the account menu or ⌘, (no title-bar gear, no Account item). Its sidebar matches the navigator's default width, so the panel edge stays put. ↑/↓ switch sections, replacing history; Escape leaves, bound to the page, so Escape in a popup closes only the popup. Sections are listed once (`core/settings/sections.ts`).
- Picture choices are a `SwatchGroup` cropped to the picture, never a `Select` naming pictures. A growing log scrolls inside its card. A snippet never has a copy button over the code. Nothing inside a card takes another surface tone.
- **Schema notes** edit in place; deleting confirms, since a note does not come back.
- **Settings → AI**: a group heading's action is never filled. Keys run only the chat, so only the chat's Pro prompt offers **Add Your Key**; every other AI prompt names Pro alone.
- **Settings → Machines is a list, then a way to add one**, never a page or dialog. A down machine's status never names it. **Connect** is never filled (Runs on connects too). A machine's URL is never typed. A refusal is the row's status line, never a toast. The desktop address row saves only on **Save**, never on blur. Runs on never lists this desktop's machine beside **This computer** and keeps a machine the account dropped.
- **Visualizer loading** is a canvas skeleton, never a spinner or pulsing controls.
- **An agent's write approval** is an `AlertDialog`: `Decline` takes initial focus, so a stray Enter never commits; `Run` is `warning` or `destructive`; Escape declines. Replacing the MCP token confirms (nothing undoes it).
- **Schema visualizer**: views and generated or computed columns are read-only (restating drops the expression); a multi-column foreign key draws one edge. **Edits are drafts, never statements**, reversible until Apply; Apply's variant carries the consequence. Drop is a menu item, never a button; **the review is its only confirmation**, so with a drop queued Apply and ⌘S open the review. The card's menu and the inspector's row menus are one menu. Draft tables stay out of auto layout. **Built for hundreds of tables**: a pointer frame re-renders only the cards and edges it touches.
- **A long job started from a dialog runs inside it**: Escape stops it first, then closes; while running, no close button and outside presses are ignored.
- **A pick-many list in a dialog is a flat `Command`**, never a column of checkboxes; only the whole-set row (**Everything**) selects the set.
- **A tool's log in a dialog follows the query logger's row**: no kind words; a failure is the log's last rows, never repeated in an alert; only steps a user would name; it keeps listening while on screen (lines can trail the result).
- **A dialog moving something between two places shows the route** as two cards and an arrow, never a sentence or a From/To grid; outcome lines never repeat the names.
- Markdown is kit `Response` only. Chat links never take the global `text-primary`; links outside the chat stay plain. The chat never passes `streaming` (per-block memoization restarts the fade). All code goes through `ResponseCodeBlock`. A reasoning part with no text renders nothing (Anthropic sends signature-only parts).
- **Calendar**: a range's middle takes the latched tint, never `bg-muted` (it vanishes on a popover); `today` never competes with a selection; `DateRange` comes from the kit, never `react-day-picker`.
- **Email sign-in is a code, never a password.** Passkeys get no entry on the form (with no account behind it a prompt offers stale credentials); the second factor is chosen on the two-factor page, never a separate step. Backup codes show only on enabling 2FA, before the QR code, since they replace the old ones at once.
- **`MeshBackground` is auth-only** (one WebGL context each); never a shader, picture or glow behind a work surface. Paper shaders parse no oklch, so a shader takes no theme colour. Cap `minPixelRatio` and `maxPixelCount`; full DPR janks.
- Scroll-to-end lifts on hover, never a flat tint.
- **App icon**: one hand-drawn image; the generator (`monorepo.md` → Dev commands) derives the rest. macOS ships it with every Icon Composer effect off (they are baked in and would double). OS-masked icons use the full-bleed image as is (iOS fills corners black; Android crops again). Pages and emails show the blue `logo.png` tile (the light plate dissolves into white), never a hand-drawn SVG.
- **The workspace menu is the workspace's own menu** (invitations, workspaces with no submenu, **Manage <name>**, **Create workspace**); the account menu keeps only account items; the theme lives only in Settings → Appearance. Nothing is reachable from two menus.
- **An action your role forbids stays visible, disabled**, saying why (tooltip, or a muted hint on a menu item); paths with no control answer with the same sentence as an error toast. A plan limit stays clickable and opens the upgrade dialog.
- **A pending invitation lives in the menu it leads into** and opens a plain `Dialog`, never an `AlertDialog` (closing means "decide later"), an inbox page or a vanishing toast.
- **Workspace members**: Leave is disabled for the last owner of a shared workspace; remove, leave and demotion to Viewer confirm.

## Website (`apps/main`)

The app's tokens and kit at page scale; both themes designed equally.

- **Navbar**: always opaque, never glass (it tints and smears); never changes size or shape on scroll; brand and navigation left, actions right, never three centred islands. The right side is only Sign in and Download. **Sign in is `ghost`**, whose `[a]:text-foreground` beats hard rule 7's global blue, never an outline chip. The release bar is in the server HTML; no bar, never a placeholder, when GitHub misses `RELEASE_BAR_WAIT_MS`.
- **The footer is flat** on the canvas, never a curtain reveal or tinted slab; no illustration, giant wordmark or animation. The root clips with `overflow-x-clip`, never `overflow-x-hidden`, which makes a scroll container and unsticks the navbar.
- **Surfaces**: cards only where they carry content; the recommended plan lifts a level, never a coloured ring; at most three plan cards per row. One accent. Headings are regular, never `font-semibold`; `5xl` and up add `tracking-tight`. No uppercase eyebrows.
- **Every homepage section is a `Chapter`**: its headline never runs past two lines (shorten the copy, never shrink the type); both columns carry text. The closing call to action is the one centred block.
- **The hero is a product shot**: an `inert` copy of the workspace from the app's own kit, changed whenever the app's chrome changes; cropped, never shrunk; the page's only shader, with no second fade. Never a badge above the headline, avatar stacks, feature lists or trust strips. The account count reserves its height (never a placeholder `0`) and is floored to thousands.
- **Features are chapters, never a bento grid. A chapter is a job the visitor does**, never a technology or a layout, ordered you, then your agents, then everyone else. The chat is the only AI feature with a chapter. **Every chapter speaks one grammar**: heading, one visual, one detail row. **The homepage shows only what sets Tamery apart.** Sync is told only by Security. Pictures are the app's real chrome on one dataset.
- **Motion is the feature doing its job, in under two seconds**, never a plain fade or a story to wait through. Typed characters use `display`, never opacity. Only stages autoplay; pictures replay on a real hover and on click; reduced motion shows the finished picture ([motion.md](motion.md)).
- **Agents** (chapter `04`) owns the MCP story, so no feature row repeats it; its dialog copies the wording of `modules/mcp/approval-dialog.tsx`.
- **CLI** (chapter `07`) never reuses the agents picture: windows side by side, never overlapping, only the acting one lit. Its claims follow `docs/cli/overview.mdx` and the CLI's own prompts.
- **Security** uses real data only: both sync states at equal weight; the copy says why anything is stored, then that the visitor decides whether passwords sync, never that they stay local by default (a new connection defaults to Full sync); only connection-string fields are labelled encrypted. Claims follow `docs/connections/security.mdx`.
- Product pictures share their parts and use kit components, never look-alike divs.
- **The account area mirrors desktop Settings**: one subject is one page; a row's destructive action is `ConfirmAction`, never a copied `AlertDialog`.
- Long-form markdown is `Response variant="document"`; `default` stays chat density.
- **The download page leads with one decision** (the detected build) and still lists every build, so the list never reshuffles per visitor.
- **Auth** keeps the Conar app linked while access is pending. Every 404 renders at the root (`notFoundMode: 'root'`).

## Docs (`apps/docs`)

The docs mirror the web account area.

- No section tabs; CLI and MCP are sidebar groups.
- **The panel is a `@container`**, so the on-page rail follows the panel's width. The narrow sticky bar must be a direct child of the panel, or its wrapper ends the sticky range.
- **Search is the app's command palette**; it never blanks while typing; matches paint through the CSS highlight API, never by rewriting text.
- Fenced code has no header row. Document prose reads in foreground and styles only bare `p` and `a`, never `data-slot` elements.
- A heading's text is not a link; its hover glyph is.
- **Links show the pointer cursor** (the exception to SKILL.md hard rule 3): one unlayered `a[href]` rule beats the kit's layered `cursor-default`.

## Share site (`apps/share`)

A public page that **looks like the app, never like a web table**; links keep the pointer, and nothing edits.

- **A centred document**, never stretched to the window. "Updated … ago" hides while under a minute. The account action streams in with no fallback, so it never blocks or shifts the page. No title bar, toolbar, pager, download or "Made with" badge.
- **The grid is `@tamery/table`'s `Grid`** with the app's recipes. Hovering a header never preloads a sort (it would query the owner's database). A failed later page keeps loaded rows and offers **Try again**; refresh polling stops after one page.
- **A read-only grid is still one keyboard surface**: one Tab stop, its ring only while focused.
- **The share site's own list is the only share list.** Changing a share stays in the app. Page and skeleton share one frame component.
- Every state that is not the table is a status page.
- **Making a share lives where the table is**: **Share** in the toolbar's ⋯, disabled with a muted "Needs Full sync" (a menu row carries no tooltip) and until the share list loads. One dialog creates and edits. The free-plan limit is checked on **Share**, never on open. **Stop sharing is never in the dialog**: dropping is the list's verb.

## Two principles behind the rest

- **The target is the whole surface, not the glyph inside it.** A control whose clickable area is its ink must be aimed at.
- **Anticipate the pointer, not the click.** Warm committed work when intent shows. Hover only reveals; it never navigates, selects, saves or opens a window. Pressing decides, which is why nav fires on mousedown.
