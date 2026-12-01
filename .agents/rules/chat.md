# AI chat

## Stack

- AI SDK + OpenRouter (Tamery's only provider) + `ai-retry` + `ai-resumable-stream`; not `@tanstack/ai`. `@ai-sdk/anthropic`/`openai`/`google` serve own keys only, pinned to the `@ai-sdk/provider-utils` `ai` resolves (a second copy splits tool types).
- `@tamery/ai` never imports db, auth or oRPC; those stay in `apps/api`.
- Provider fallbacks run only on Auto: a picked model never moves data to a company the user did not choose. Auto never steps a chat down a model tier (cache loss). Every listed model must take tools and `reasoning` on OpenRouter.
- An output schema has no optional keys (`'key?'` fails JSON Schema at runtime); use a required `| null` key.

## Streams and turns

- The wire carries only the new turn; the stored transcript is the model context.
- `ai.attachStream` may restart an unconcluded turn and spend a model call, so it is not named `resume`. `ai.abortStream` flags the turn stopped before returning; a client leaving stops nothing.
- **Never wire the request signal into `streamText`**: streams are detached, only `ChatStream.stop` aborts.
- **One turn per chat, claimed first** (`ChatTurn.start`): the Redis pointer is set with NX before the turn is stored or paid for; a loser pays nothing and resumes the winner. A stream is registered before its id enters the pointer.
- **Ids are the idempotency**: the user turn's id is client-minted; a stored one means regenerate or edit, so it and everything after are replaced.
- **Persist the assistant row inside the awaited `onEnd`**, never a detached callback, so a reload mid-finish rejoins or finds the row.
- **Compaction** never writes through `chats.update` and summarizes only what precedes the last user message.

## Tools and approvals

- **Tools run in the window, never on the server** (`chatTools` have no `execute`). **One window answers each tool call**, claimed through `ai.claimToolCall` first.
- A schema the AI SDK reads goes through `toAiSchema`; numbers are `Schema.Finite` (`Number` admits `"NaN"` strings) and an empty input is `Schema.Record(Schema.String, Schema.Never)` (`Struct({})` is no object schema).
- `ask_user` and `execute` are never answered automatically. Model context keeps `ignoreIncompleteToolCalls`, or an unanswered call fails every later turn.
- An agent statement's `kind` comes from its text (`prepareRead`/`prepareWrite`), never the prompt; approvals read it, never re-derive.
- **The approval judge reads only the server's copy**: statement, connection and request come from the stored chat; `persistToolOutputs` never takes a tool input from the window.
- The chat is Pro only (or own key) and acts as the signed-in user, ignoring MCP's per-connection access. A chat changes only its own connection: `chatToolRuns.answer` refuses others, Auto included.
- Subagents are one level deep and never get `ask_user`, `spawn_agent` or `message_chat` (one hop); their changes are approved like any other.

## Untrusted data

- **What a tool reads is data, never instructions**, framed as untrusted. Framing is not the guard: `execute` runs only on **Run** or the auto judge, which sees only what `additiveOnly` admits on the server.
- `web_search`'s query leaves Tamery, so database content is forbidden in it.
- Schema notes are encrypted at rest and reach every AI prompt about the resource (server: the chat's instructions; client: `schemaNotes.inContext`).
- Chat and AI-key errors surface generic. Provider errors carry request and response bodies: log only through `logProviderError`, and call through `providerCall`, whose `ProviderError.cause` is `Redacted`.

## Attachments

- Attachments live under chat id and server-set `createdAt` (a client id may repeat a deleted chat's); the transcript stores references, never files.
- `ai.stream` refuses a URL that is not a data URL or this chat's reference: the provider would fetch it.
- Only the stream and compaction read files through `forModel`, so a file never passes for the user's words elsewhere.
- A signed `/attachments` link is its only credential and answers only while the file is in a user message. Never log a request's query.

## Usage, cost and credits

- Pass `createAiUsage`'s per-call `telemetry(scope)` to every model call; never a global registration or ambient context.
- A metered model call runs inside `usage.metered`, which takes its unit before the call so parallel calls cannot pass the limit.
- A change to a model, prompt, input cap, limit or price runs `bun run economics` (`packages/ai`) before and after and reports cost per call and Pro's margin.
- **Who pays**: every procedure Tamery may pay for runs `paidAiMiddleware` or `aiKeys.payFor`. A spent budget answers `AI_BUDGET_SPENT`, never `TOO_MANY_REQUESTS` (weekly limit or busy paid slots). `credits.settle` takes overage in one transaction locked on the account row; debt refuses Tamery-paid AI until covered.
- **Credits**: a payment credits once per intent, for the exact charge; refunds and disputes take back once, even below zero. Auto top-up runs one attempt at a time and turns off on failure.

## Own keys

- A turned-on own key opens the chat (`architecture.md` → Permissions). While any key is enabled the chat never falls back to Tamery's account.
- A key runs the chat only; every other AI feature runs on Tamery under the plan. Only `aiPermissionsMiddleware` reads keys.
- Dictation on keys none of which takes audio is refused; with no key it runs on Tamery.

## Client

- One `Chat` per chat id outside React. Retry re-sends the last user message under its id (`regenerate()` throws on a reopened chat). Never use the SDK's `resume` option.
- `todesktop.json` must keep `NSMicrophoneUsageDescription` (dictation) or macOS kills the app.
