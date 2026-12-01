# Code standards (Ultracite)

Ultracite (Oxlint + Oxfmt): `pnpm run check`, `pnpm run fix`; per file `pnpm oxlint --fix` + `pnpm oxfmt`. CI also runs `check:deprecated` and `check:css-tokens`.

- `oxlint.config.ts` turns a rule off only where the preset contradicts this repo, reason inline; a failing rule is a defect to fix.
- A ban an AST selector can express is a `tamery/no-restricted-syntax` entry, never a new plugin rule. An override replaces its whole option list, so restate it from the shared arrays.

## Comments

**A comment is a warning or it does not exist** (repo-wide, any file type). Write one only for a constraint the code hides that an innocent edit would break: a dialect or platform trap, a race or ordering, the reason for a lint or type escape, a pointer to a file that must change in sync, a security invariant, a non-obvious contract. Never when the code visibly enforces it. Rationale, what the code does, history and section headers go in names or nowhere.

First rename or restructure until the code says it. A kept warning is `WARN(<kind>): …` in any comment syntax, one per place, at most 160 characters; kinds are in `packages/configs/oxlint-plugin.ts`, and a comment fitting none is deleted. The rule lints JS/TS only and rejects every other comment; a lint escape's reason goes in its directive (`-- reason`, same limit). CI fails any directive disabling it.

## Design-system lint (`@shadcn/lint`)

`shadcn/*` enforces `tamery-ui` hard rules (`no-restyle` = rule 11).

- A `no-restyle` finding means the kit lacks a variant or prop: add it in `packages/ui`, never silence the call site. Only a component owning no surface (`ScrollArea`, primitive triggers, layout) gets a contract in `oxlint.config.ts`.
- Dynamic values go through custom properties (`w-(--x)` + `style={{ '--x': … }}`); `require-static-classes` allows ternaries of literals and `cn(…, cond && '…')`.
- A workspace rendering kit classes needs a `components.json` pointing at the kit's `globals.css`, or `no-unknown-classes` checks stock Tailwind.

## No import cycles

`import/no-cycle` passes; never add an override. `import type` still closes a cycle.

- A module composing children never defines what they import: shared pieces go in a leaf below both (`types.ts`).
- A factory takes its dependencies, never looks itself up (`getCollections()`).
- No `core/*` barrels in apps: import the owning leaf.

## Repo-specific, not linted

- Seitu `useSubscription`s feeding effect deps stay separate: it deep-compares selector results.
- **One subject per file**: a second component, a stateful hook, a layout branch or a helper set gets its own file, however short. Library plumbing goes to the package owning it.
- One `utils.ts` per folder for unrelated one-offs; no nested `utils/` except an app's `src/utils/`.
- A prefetch is `queryClient.query({ ...options, staleTime: 'static' })` in `silently()`.
- **Absence is `null`**, never `undefined`: convert library `undefined` on entry (`?? null`); omittable props and params stay `?:`. `''` is never a placeholder.
- **A cast is a smell**: use the dependency's exported type or `z.infer`, narrow or parse; a surviving cast sits at a wire boundary with a warning comment.
- **Parse with parsers** (`URL.parse`, an existing reader, zod formats); a regex only for one small token.
- An Effect schema inside zod is `z.custom<T>(Schema.is(x))`, unioned in Effect (one definition); a Standard Schema consumer gets `Schema.toStandardSchemaV1(x)`.
- `useState` freezing a first-render value: `const [thing] =` under a `react/hook-use-state` disable with its reason; never keep a setter alive to please lint.
- Thunks are arrows (libraries pass them a context or signal). `Result.try` and `Effect.tryPromise` keep the throw: read it via `toError` (`@tamery/shared/utils`).
- **One object per concept** for operations sharing state or a key builder (`activeStream = { claim, get, key, release }`); independent helpers stay flat.
- **Inline a one-caller helper and a wrapper that only renames a call**, unless reused, recursive, the function is the value, or its signature adds types.
- Derive or look up = `getX`, never `xOf`; lookup tables are nouns; actions are verbs. Name the thing, not the mechanism (`chatStream.resume(chatId)`).
