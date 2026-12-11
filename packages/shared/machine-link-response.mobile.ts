// WARN(engine): React Native's `Response` drops a stream body and has no `body`, which Effect's HTTP client reads the answer from.
export const toLinkResponse = (
  body: ReadableStream<Uint8Array> | null,
  init: ResponseInit
): Response => Object.assign(new Response(null, init), { body })
