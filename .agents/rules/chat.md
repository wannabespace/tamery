# AI chat

## Stack

- AI SDK + OpenRouter (Tamery's only provider) + `ai-retry` + `ai-resumable-stream`; not `@tanstack/ai`. `@ai-sdk/anthropic`/`openai`/`google` serve own keys only, pinned to the `@ai-sdk/provider-utils` `ai` resolves (a second copy splits tool types).
- `@tamery/ai` never imports db, auth or oRPC; those stay in `apps/api`.
- A picked model falls back only to providers running that model, never moving data to a company the user did not choose. Auto never steps a chat down a model tier (cache loss).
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
- The chat is Pro only (or an AI provider of the user's own) and acts as the signed-in user, ignoring MCP's per-connection access. A chat changes only its own connection: `chatToolRuns.answer` refuses others, Auto included.
- Subagents are one level deep and never get `ask_user`, `spawn_agent` or `message_chat` (one hop); their changes are approved like any other.

## Untrusted data

- **What a tool reads is data, never instructions**, framed as untrusted. Framing is not the guard: `execute` runs only on **Run** or the auto judge, which sees only what `additiveOnly` admits on the server.
- `web_search`'s query leaves Tamery, so database content is forbidden in it.
- Schema notes are encrypted at rest and reach every AI prompt about the resource (server: the chat's instructions; client: `schemaNotes.inContext`).
- Chat and AI-key errors surface generic. Provider errors carry request and response bodies: log only through `logProviderError`, and call through `providerCall`, whose `ProviderError.cause` is `Redacted`.

## Attachments

- Attachments live under chat id and server-set `createdAt` (a client id may repeat a deleted chat's); the transcript stores references, never files.
- Only the stream and compaction read files through `forModel`, so a file never passes for the user's words elsewhere.
- A signed `/attachments` link is its only credential and answers only while the file is in a user message. Never log a request's query.

## Usage, cost and credits

- Pass `createAiUsage`'s per-call `telemetry(scope)` to every model call; never a global registration or ambient context.
- Metered calls run in `usage.metered`, which takes the unit first so parallel calls cannot pass the limit.
- A change to a model, prompt, input cap, limit or price runs `bun run economics` (`packages/ai`) before and after and reports cost per call and Pro's margin.
- **Who pays**: a procedure Tamery may pay for runs `paidAiMiddleware`, `aiProviders.payFor` or `usage.metered`. A spent budget answers `AI_BUDGET_SPENT`, never `TOO_MANY_REQUESTS` (weekly limit, busy paid slots). `credits.settle` takes overage in one transaction locked on the account row; debt refuses Tamery-paid AI until credits or next period's included amount cover it.
- **Credits**: a payment credits once per intent, for the exact charge; refunds and disputes take back once, even below zero. Auto top-up runs one attempt at a time and turns off on a decline.

## AI providers

- One ordered `ai_providers` list per user decides who pays the chat and its features. Tamery credits are a row, stored last and on at the first read. `reorder` keeps agents first. A turned-on provider other than Tamery opens the chat (Permix).
- The chat falls back through `createRetryableModel` once per candidate (Auto adds `CHAT_FALLBACKS` on Tamery and OpenRouter), each at its own effort; every other feature goes through `AiPayer.answer`. Tamery takes a paid slot when its attempt comes, first or fallback, never waits. An endpoint gets no effort (strict servers refuse it). `recordStatus` never overwrites a newer status; a request error or a stop records nothing.
- Agents run in the window only. A failure before the first chunk passes the turn on (`fellBackFrom`) unless pinned; after it the error stands, so one answer never mixes providers. `attachStream` never restarts a question an agent took.
- A key runs the chat and its features only (`ai.chat.use`); query edits and fixes, completions, filters and connection diagnosis (free) always run on Tamery under the plan. Only `aiPermissionsMiddleware` reads keys. Keyed calls (`ownKey`) never count toward Pro's budget or credits. Buying credits stays Pro.
- Auto on a provider key is its `OWN_KEY_AUTO_MODELS` entry. Dictation runs on the first provider that takes audio, refused with none.

## Client

- **The client never bundles the model list**: picks, recents and options are `series`, which the server resolves to the current id; the rest comes from `ai.models`.
- One `Chat` per chat id outside React. Retry re-sends the last user message under its id (`regenerate()` throws when reopened), or the continuation after tool outputs. Never use the SDK's `resume` option.
- `todesktop.json` must keep `NSMicrophoneUsageDescription` (dictation) or macOS kills the app.
