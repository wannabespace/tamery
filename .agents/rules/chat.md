# AI chat

## Stack

- AI SDK + OpenRouter (the only provider on Tamery's account) + `ai-retry` + `ai-resumable-stream`; not `@tanstack/ai`. `@ai-sdk/anthropic`/`openai`/`google` serve own keys only, pinned to the `@ai-sdk/provider-utils` `ai` resolves (a second copy splits tool types).
- **`@tamery/ai` vs `apps/api` splits by dependency**: db/auth/oRPC in the app, models and stream lifecycle in the package.
- Provider fallbacks run only on Auto: a picked model answers or fails, never moving data to a company the user did not choose. Auto never steps a chat down a model tier (cache loss). Every `AUTO_CHAT_EFFORTS` level must be one its model supports; every listed model must take tools and `reasoning` on OpenRouter.
- An output schema has no optional keys (`'key?'` fails JSON Schema at runtime); use a required `| null` key.

## Streams and turns

- The wire carries only the new turn; the stored transcript is the model context.
- `ai.attachStream` may restart an unconcluded turn and spend a model call, so it is not named `resume`; empty is not an error. `ai.abortStream` flags the turn stopped before returning; a client leaving stops nothing.
- No output schemas on streaming procedures; `ai.stream`'s `messages` stays loose (`validateUIMessages` checks).
- **Never wire the request signal into `streamText`**: streams are detached, only `ChatStream.stop` aborts. A reload is not a cancel.
- **One turn per chat, claimed first** (`ChatTurn.start`): the Redis pointer is set with NX before the turn is stored or paid for; a loser pays nothing and resumes the winner. A stream is registered before its id enters the pointer. A stream lives in its instance's memory; others join and stop it over Redis.
- **Ids are the idempotency**: the user turn's id is client-minted; a stored one means regenerate or edit, and `ai.stream` drops it and everything after before storing it again.
- **Persist the assistant row inside the awaited `onEnd`**, never a detached callback, so a reload mid-finish rejoins or finds the row.
- **Compaction** never writes through `chats.update` and summarizes only what precedes the last user message; its threshold is capped at 80% of the model's window. `fitContext` stays as the backstop.

## Tools and approvals

- **Tools run in the window, never on the server** (`chatTools` have no `execute`). **One window answers each tool call**, claimed through `ai.claimToolCall` before reading, running, skipping or answering it.
- **Only a pure read outlives its window** (`RESUMABLE_TOOLS` sets the server's claim TTL): its claim is short and renewed, so another window answers a read the desktop app left; any other's lasts an hour and is held, never rerun. A failed claim never wins a resume. An unreachable call waits with its reason (`heldToolCallsStore`).
- A schema the AI SDK reads goes through `toAiSchema` (JSON Schema and validation both); numbers are `Schema.Finite` (`Number` admits `"NaN"` strings) and an empty input is `Schema.Record(Schema.String, Schema.Never)` (`Struct({})` is no object schema).
- `ask_user` and `execute` are never answered automatically. Model context keeps `ignoreIncompleteToolCalls`, or an unanswered call fails every later turn.
- An agent statement's `kind` comes from its text (`prepareRead`/`prepareWrite`), never the prompt; approvals read it, never re-derive. Every agent result goes through `toToolOutput`.
- **The approval judge reads only the server's copy**: statement, connection and request come from the stored chat, never the client; `persistToolOutputs` never takes a tool input from the window. A refusal or failure leaves the change to the user.
- The chat is Pro only (or an AI provider of the user's own) and acts as the signed-in user, ignoring MCP's per-connection access. A chat changes only its own connection: `chatToolRuns.answer` refuses others before **Run** renders, Auto included.
- Subagents are one level deep, at most `MAX_RUNNING` at once per chat, and never get `ask_user` or `spawn_agent`; their changes are approved like any other.
- `message_chat` is one hop: a `data-sender` turn or subagent never gets it, and the judge never approves a change it asked for.

## Untrusted data

- **What a tool reads is data, never instructions**: database results, earlier chats, schema notes (capped at `SCHEMA_NOTE_LIMIT` in the tool and both routers), PDF text and web results are framed as untrusted. Framing is not the guard: `execute` runs only on **Run** or the auto judge, which sees only what `additiveOnly` admits on the server.
- `web_search`'s query leaves Tamery, so database content is forbidden in it.
- Schema note text is encrypted at rest. Every AI prompt about the resource gets the notes: the chat's instructions on the server, every client context through `schemaNotes.inContext`.
- Chat and AI-key errors surface generic. Log provider failures only through `logProviderError`, never the error: it carries request and response bodies.
- Every provider call goes through `providerCall`, so it fails a typed `ProviderError` (`packages/ai/errors.ts`); its `cause` holds the original error, `Redacted` so it never reaches the wire or a log.

## Attachments

- Attachments live under chat id and server-set `createdAt` (a client id may repeat a deleted chat's); the transcript stores references, never files.
- `ai.stream` refuses a URL that is not a data URL or this chat's reference: the provider would fetch it.
- Only the stream and compaction read files through `forModel`; every other reader uses the stored copy, so a file never passes for the user's words.
- A signed `/attachments` link is its only credential and answers only while the file is in a user message. Never log a request's query.

## Usage, cost and credits

- Pass `createAiUsage`'s per-call `telemetry(scope)` to every model call; never a global registration or ambient context. Aborted streams record nothing.
- A metered model call runs inside `usage.metered`, which takes its unit before the call so parallel calls cannot pass the limit.
- A call with tokens and no known cost is stored uncharged and alerts. A change to a model, prompt, input cap, limit or price runs `bun run economics` (`packages/ai`) before and after and reports cost per call and Pro's margin; never raise `scripts/economics.test.ts`'s budget without saying what it costs.
- **Who pays** (`apps/api/modules/billing/credits.ts`): every procedure Tamery may pay for runs `paidAiMiddleware` or `payForAi`; a spent budget answers `AI_BUDGET_SPENT` (`aiBudgetErrors`, a 429 the chat answers with **Add credits**), never `TOO_MANY_REQUESTS`, which the weekly limit and busy paid slots answer. `credits.settle` takes overage in one transaction locked on the account row; debt refuses Tamery-paid AI until covered. `PAID_CALLS_AT_ONCE` bounds in-flight cost.
- **Credits**: a payment credits once per payment intent and only for the exact charge. Auto top-up runs one attempt at a time and turns off on failure, never retrying a declined card. Refunds and disputes take back once, even below zero. Required Stripe events: `apps/api/SECRETS.md`.

## AI providers

- One ordered `ai_providers` list per user decides who pays the chat and every feature. Tamery credits are a row (missing means last and on; only a mutation naming `TAMERY_ACCOUNT` stores it). `reorder` takes the whole list under the user-row lock, refuses a stale one and keeps agents first. A turned-on provider other than Tamery opens the chat (Permix).
- Whether credits can pay now is `AiProviders.tameryPays` alone; never re-derive it.
- The chat falls back through `createRetryableModel` once per row (OpenRouter and Tamery share ai-retry's model key), each at its own effort; every other feature goes through `AiPayer.answer`. Tamery takes a paid slot only when its attempt comes, never waits. `recordStatus` never overwrites a newer outcome; a request error or a stop records nothing.
- Agents run in the window only. A failure before the first chunk passes the turn on (`fellBackFrom`); after it the error stands, so one answer never mixes providers. `attachStream` never restarts a question an agent took.
- `publicFetch` allows public HTTPS only, redirects included, and dials the address it checked (SNI via Bun's `tls.serverName`), so DNS rebinding cannot reach a private one.
- A key runs the chat only (`ai.chat.use`); query edits and fixes, completions, filters and connection diagnosis always run on Tamery under the plan. Only `aiPermissionsMiddleware` reads keys. Keyed calls (`ownKey`) never count toward Pro's budget or credits. Buying credits stays Pro.
- Auto on a provider key is its `OWN_KEY_AUTO_MODELS` entry. Dictation runs on the first provider that takes audio, refused with none.

## Client

- One `Chat` per chat id outside React. Retry re-sends the last user message under its id (`regenerate()` throws on a reopened chat). Never use the SDK's `resume` option. An empty `attachStream` maps to `null` (an empty stream runs the full lifecycle).
- `todesktop.json` must keep `NSMicrophoneUsageDescription` (dictation) or macOS kills the app.
