export const toLinkResponse = (
  body: ReadableStream<Uint8Array> | null,
  init: ResponseInit
) => new Response(body, init)
