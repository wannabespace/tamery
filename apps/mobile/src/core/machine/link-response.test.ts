import { afterEach, expect, test } from 'bun:test'
import { createRequire } from 'node:module'

import { toLinkResponse } from '@tamery/shared/machine-link-response.mobile'
import { Effect, Stream } from 'effect'
import { HttpClientRequest, HttpClientResponse } from 'effect/http'

// WARN(engine): Stands in for React Native's native FileReader; whatwg-fetch reads a string body through it, and looks for it once, on load.
globalThis.FileReader = class {
  onerror: ((error: unknown) => void) | null = null
  onload: (() => void) | null = null
  result: ArrayBuffer | null = null
  readAsArrayBuffer(blob: Blob) {
    void this.read(blob)
  }
  async read(blob: Blob) {
    try {
      this.result = await blob.arrayBuffer()
      this.onload?.()
    } catch (error) {
      this.onerror?.(error)
    }
  }
  // WARN(cast): Only what whatwg-fetch calls.
} as unknown as typeof FileReader

// WARN(engine): React Native's own `whatwg-fetch`, which only it depends on, so the test reads it through react-native.
const native = createRequire(import.meta.resolve('react-native/package.json'))(
  'whatwg-fetch'
  // WARN(cast): The package ships Flow types only.
) as { Request: typeof Request; Response: typeof Response }

const web = { Request: globalThis.Request, Response: globalThis.Response }

afterEach(() => {
  globalThis.Request = web.Request
  globalThis.Response = web.Response
})

const encode = (text: string) => new TextEncoder().encode(text)

test('React Native’s request hands over a string body', async () => {
  const request = new native.Request('tamery-link://machine/rpc', {
    body: '{"_tag":"Request"}\n',
    method: 'POST',
  })
  expect(new Uint8Array(await request.arrayBuffer())).toEqual(
    encode('{"_tag":"Request"}\n')
  )
})

test('the phone seam gives Effect’s HTTP client a streamed answer as it came', async () => {
  globalThis.Response = native.Response
  const chunks = ['{"_tag":"Chunk"}\n', '{"_tag":"Exit"}\n']
  const response = HttpClientResponse.fromWeb(
    HttpClientRequest.post('tamery-link://machine/rpc'),
    toLinkResponse(
      new ReadableStream<Uint8Array>({
        start: (controller) => {
          for (const chunk of chunks) {
            controller.enqueue(encode(chunk))
          }
          controller.close()
        },
      }),
      { headers: { 'content-type': 'application/ndjson' }, status: 200 }
    )
  )
  expect(response.status).toBe(200)
  const text = await Effect.runPromise(
    response.stream.pipe(Stream.decodeText(), Stream.mkString)
  )
  expect(text).toBe(chunks.join(''))
})
