# TanStack Query → Effect Atom migration (PR #1090, temporary guide)

Goal: `apps/app` drops `@tanstack/react-query` for `effect/reactivity` (Atom, AtomRpc, Reactivity, AsyncResult) and `@effect/atom-react` hooks. TanStack DB (collections, `useLiveQuery`) stays. Behaviour stays the same unless this guide says otherwise.

## Foundation (already in place, do not re-create)

- `~/lib/runtime`: `registry` (the one `AtomRegistry`, provided in `routes/__root.tsx`), `runtime` (ManagedRuntime; also provides `AtomRegistry` and `Reactivity`), `atomRuntime` (factory sharing the runtime's memo map), `appAtoms` (atom runtime with the app layer: `QueryTransport`, `DeviceEncryption`, `RunnerRuns`), `prefixKeys(...segments)` and `reactivityKey(...segments)`.
- `~/lib/api`: `api` (flat Effect client for imperative calls, unchanged) and `Api` (`AtomRpc.Service`): `Api.query(tag, payload, { reactivityKeys })`, `Api.mutation(tag)`, `Api.runtime.fn`, `Api.use`.
- `~/lib/posthog`: `tracked(event, properties?)` replaces mutation `meta: { event, properties }`.
- `~/hooks/use-keep-previous`: `useKeepPrevious(result)` replaces `placeholderData: keepPreviousData` (TanStack's global default) where a query's key changes with props.
- `createQuery` runs record `failedAttempt` themselves; nothing else needs it.
- Samples: `modules/account/sessions.tsx`, `modules/account/session-row.tsx`, `core/queries/connection/version.ts` with `routes/_protected/-components/connection-icon-with-version.tsx`.

## Mapping

| TanStack | Atom |
| --- | --- |
| `rpc.X.queryOptions({ input })` | `Api.query('X', input, { reactivityKeys: ['X'] })` (a family: same args → same atom). The key is always the tag. |
| `queryOptions({ queryKey, queryFn: runtime.runPromise(effect) })` | Module-level `Atom.family((params) => appAtoms.atom(effect).pipe(atomRuntime.withReactivity(prefixKeys(...old queryKey segments)), Atom.setIdleTTL('5 minutes')))`. Family args are what the effect reads; equal args (structural) share an atom. Always `atomRuntime.withReactivity`, never `Atom.withReactivity` (another `Reactivity`). |
| `staleTime: Infinity` (non-API default) | `Atom.setIdleTTL('5 minutes')` (TanStack's gcTime). API queries get no TTL: unmounted, they refetch on the next mount, like `staleTime: 0`. An explicit finite `staleTime` → `Atom.setIdleTTL` of that duration or AtomRpc's `staleTime`/`timeToLive`. |
| `useQuery(...)` | `const result = useAtomValue(atom)` → `AsyncResult`. `data`: `AsyncResult.isSuccess(result) ? result.value : …` or `Option.getOrUndefined(AsyncResult.value(result))` (also yields a previous value while waiting). `isPending`: `AsyncResult.isInitial(result)`. `isFetching`: `result.waiting`. `error`: `AsyncResult.isFailure(result)` + `Cause.squash(result.cause)`. |
| `throwOnError: true` (non-API default) | Where the component relied on it, `if (AsyncResult.isFailure(result)) throw Cause.squash(result.cause)`. Where it set `throwOnError: false`, render the failure as before. |
| `enabled: false` / `skipToken` | Mount the reading component only when enabled (move `useAtomValue` into a child rendered conditionally). |
| `select` | Compute from the value in render, or `Atom.map` / `Atom.mapResult` at module level. |
| `refetchInterval: n` | `Atom.withRefresh(Duration)` on the module-level atom. |
| `refetch()` | `useAtomRefresh(atom)` or `registry.refresh(atom)`. |
| `useQueries` | One `useAtomValue` per atom via a child component per item, or one atom that reads the others with `get.result(atom)` / `Effect.all`. |
| `useInfiniteQuery` | `appAtoms.pull(stream)` (or `Atom.pull`) over `Stream.paginate` pages; `useAtom(pullAtom)` gives `PullResult` (`items`, `done`), writing pulls the next page. |
| `useIsFetching({ queryKey })` | `useAtomValue(thatAtom).waiting`; several atoms → read each. |
| `useMutation({ mutationFn, onSuccess, onError, meta })` | A module-level `Api.runtime.fn<Arg>()(effect, { reactivityKeys })` (or `appAtoms.fn` for non-API work) with side effects inside the effect (`Effect.tap(() => Effect.sync(() => toast.success(...)))`, `tracked('event')`). In the component: `useAtomSet(atom, { mode: 'promiseExit' })` and `useAtomValue(atom).waiting` for pending. Per-item actions (rows) use `Atom.family((id) => …fn…)` so each item has its own pending state and calls never interrupt each other. A global one-shot action may use `Api.mutation('X')` with `{ payload, reactivityKeys }`. No-argument fns use `fn<undefined>()` and are called with `(undefined)` (`void` fails lint). |
| `mutate(input, { onSuccess })` | `const exit = await set(input); if (Exit.isSuccess(exit)) …` (or put it in the effect). |
| `queryClient.invalidateQueries({ queryKey })` | In an fn: `reactivityKeys` option, or `yield* Reactivity.invalidate([reactivityKey(...prefix)])`. Outside atoms: `runtime.runPromise(Reactivity.invalidate([...]))` or `registry.refresh(atom)`. Invalidate with the exact prefix string (`reactivityKey('connection-resource', id)`); a query registers every prefix via `prefixKeys`, so a prefix reaches every query under it, like TanStack's partial matching. Never pass the record form `{ a: [id] }` to invalidate: it also hits the bare `a` key. |
| `queryClient.setQueryData` | Prefer invalidation (one refetch). Real optimistic UI: `Atom.optimistic(queryAtom)` + `Atom.optimisticFn`, or a writable atom (`Atom.make(initial)` + `registry.set`). |
| `queryClient.getQueryData` / `fetchQuery` / `ensureQueryData` | `registry.get(atom)` for the current result, or `runtime.runPromise(AtomRegistry.getResult(atom))` to wait for a value. Imperative API reads can call `api.X(input)` directly. |
| `cancelQueries` / `removeQueries` / `resetQueries` | Usually unnecessary (an atom interrupts its fiber on refresh/unmount). `registry.reset()` clears everything (sign-out does this). |

## Rules

- Atoms are module-level constants or `Atom.family` results, never created in render (a new atom each render never caches).
- Keep TanStack DB as is. Keep `api` for imperative calls in collections, sync and transports.
- Native Effect over hand-rolled helpers; no new single-use helpers; comments only as `WARN(...)` (see `.agents/rules/code-style.md`).
- Tests that mock `queryClient` or `~/lib/rpc` move to the atom equivalents (a real `AtomRegistry.make()` and `registry.get`).
- Every changed user action keeps its PostHog event (`tracked`).
- Checks before you report: `cd apps/app && bun check` (0 errors), `bunx ultracite fix <files> && bunx ultracite check <files>` (0 errors), `cd apps/app && bun run test`, `bun scripts/check-app-graph.ts`.
