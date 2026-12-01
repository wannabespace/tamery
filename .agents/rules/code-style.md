# Code standards (Ultracite)

Ultracite (Oxlint + Oxfmt): `pnpm run check`, `pnpm run fix`, per file `pnpm oxlint --fix` + `pnpm oxfmt`. CI also runs `pnpm run check:deprecated` (the same config with `--type-aware`, narrowed to `typescript/no-deprecated`: the preset's other type-aware rules are thousands of findings and 8× slower) and `check:css-tokens`.

- `oxlint.config.ts` turns a rule off only where the preset contradicts this repo, reason inline; a failing rule is a defect to fix. Find unused disables with `--report-unused-disable-directives`.
- A ban an AST selector can express is a `tamery/no-restricted-syntax` entry (ESLint's `no-restricted-syntax`, which oxlint lacks), never a new plugin rule. An override replaces its whole option list, so restate it from the shared arrays.
- Lint vetoes: three-way values are an `if` chain (`no-nested-ternary`); an `indexOf(… as HTMLElement)` cast stays (`prefer-array-index-of`); object state is `[thing, setThing]`, destructured on the next line (`hook-use-state`).

## Comments

**A comment is a warning or it does not exist** (repo-wide, any file type). Write one only for a constraint the code hides that an innocent edit would break: a dialect or platform trap, a race or ordering, the reason for a lint or type escape, a pointer to a file that must change in sync, a security invariant, a non-obvious contract. Never when the code visibly enforces it. Rationale, what the code does, history and section headers go in names or nowhere.

Default to no comment: first rename or restructure until the code says it. A kept warning is one sentence of at most 160 characters, `WARN(<kind>): …` (`// WARN(race): …`, `/** WARN(engine): … */`, `{/* WARN(sync): … */}`, `# WARN(…): …` outside JS), kind one of `engine` (database, runtime, platform or library behaviour), `race` (concurrency, ordering, locks, interruption), `sync` (names the other place that must change), `security`, `contract` (what callers must honour that types cannot express), `cast` (why a type escape is safe). A comment that fits no kind is deleted. `tamery/no-comments` (`packages/configs/oxlint-plugin.ts`) rejects every other comment, longer warnings and any directive disabling it; a lint escape's reason goes in its directive (`-- reason`).

## Design-system lint (`@shadcn/lint`)

`shadcn/*` enforces `tamery-ui` hard rules (`no-restyle` = rule 11). Dynamic values go through custom properties (`w-(--x)` + `style={{ '--x': … }}`).

- A `no-restyle` finding means the kit lacks a variant or prop: add it in `packages/ui`, never silence the call site.
- Only a component owning no surface (`ScrollArea`, primitive triggers, layout) gets a contract in `oxlint.config.ts`, never as a shortcut around a missing variant.
- `require-static-classes`: no class names passed as data or built by a helper; ternaries of literals and `cn(…, cond && '…')` are fine.
- A disable is the last resort: `// oxlint-disable-next-line shadcn/<rule> -- <reason>`.
- A workspace rendering kit classes needs a `components.json` pointing at the kit's `globals.css`, or `no-unknown-classes` checks stock Tailwind.

## No import cycles, no star barrels

`import/no-cycle` and `oxc/no-barrel-file` pass; never add an override. `import type` still closes a cycle.

- A module composing children never defines what they import: shared pieces go in a leaf below both (`types.ts`, a toolkit beside its registry).
- A factory takes its dependencies, never looks itself up (`getCollections()`).
- No `core/*` barrels in apps: import the owning leaf.

## Repo-specific, not linted

- Seitu `useSubscription`s feeding effect deps stay separate: it deep-compares selector results.
- **One subject per file**: a second component, a stateful hook, a layout branch or a helper set gets its own file, however short; 300 lines is the ceiling, not the trigger. Library plumbing goes to the package owning it (`@tamery/monaco`).
- **Name a file after its subject**. One `utils.ts` per folder for unrelated one-offs; no nested `utils/` except an app's `src/utils/`.
- A prefetch is `queryClient.query({ ...options, staleTime: 'static' })` in `silently()`.
- **Use the dependency's exported type**, never rebuild it. A schema's type is `z.infer<typeof schema>`.
- **Absence is `null`**, never `undefined`: convert library `undefined` on entry (`?? null`); a meaningful state (loading) gets its own name; omittable props and params stay `?:`.
- **`''` is never a placeholder**: use `null` or a `const` assigned once; `''` only where empty is a real value.
- **A cast is a smell**: narrow or parse with zod; a surviving cast sits at a wire boundary with a warning comment.
- **Parse with parsers** (`URL.parse`, an existing reader, zod formats); a regex only for one small token, a named constant written once.
- Name magic numbers; a value with no reason gets no constant.
- Modern built-ins over hand-rolled loops, when shorter and clearer.
- `import { z } from 'zod'`, never a subpath or `* as z`.
- An Effect schema inside zod is `z.custom<T>(Schema.is(x))`, unioned in Effect (one definition, no drift); a Standard Schema consumer gets `Schema.toStandardSchemaV1(x)`.
- `useState` freezing a first-render value: `const [thing] =` under `// oxlint-disable-next-line react/hook-use-state -- <reason>`; never keep a setter alive to please lint.
- Empty `catch` and fallback `try`: `architecture.md` → Reach for the library. Thunks are arrows (they get a context or signal argument). `Result.try` fails with the throw itself, `Effect.tryPromise`'s `UnknownError` keeps it in `cause`: read either via `toError` (`@tamery/shared/utils`).
- **One object per concept** for operations sharing state or a key builder (`activeStream = { claim, get, key, release }`); independent helpers stay flat.
- **Inline a one-caller helper** unless reused, recursive or needed for `complexity`; default prop values stay hoisted consts.
- **Inline a wrapper that only renames a call**, at any caller count, unless the function is the value (callback, getter) or its signature adds types.
- Derive or look up = `getX`, never `xOf`; lookup tables are nouns; actions are verbs.
- **Name the thing, not the mechanism** (`chatStream.resume(chatId)`); no `pointer`/`map`/`handler`, no stutter.
