import { describe, expect, test } from 'bun:test'

import type { LinkFrame, LinkRequest } from './machine-link'
import {
  createLinkAnswerer,
  createLinkFetch,
  MACHINE_LINK_HOST,
  machineLink,
} from './machine-link'

const machineKeys = machineLink.keyPair()

const streamed = (parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start: (controller) => {
      for (const part of parts) {
        controller.enqueue(new TextEncoder().encode(part))
      }
      controller.close()
    },
  })

const echo = async (request: Request) =>
  new Response(
    streamed([
      `${request.method} ${new URL(request.url).pathname} `,
      request.headers.get('host') ?? '',
      ` ${request.headers.get('authorization') ?? ''} `,
      await request.text(),
    ]),
    { headers: { 'x-answer': 'yes' }, status: 201 }
  )

const relayThrough = (
  answerer: ReturnType<typeof createLinkAnswerer>,
  change: (frames: LinkFrame[], request: LinkRequest) => LinkFrame[] = (
    frames
  ) => frames
) =>
  async function* relay(request: LinkRequest, signal: AbortSignal) {
    const frames: LinkFrame[] = []
    await answerer(
      request,
      (frame) => {
        frames.push(frame)
        return Promise.resolve()
      },
      signal
    )
    yield* change(frames, request)
  }

const post = (
  relay: ReturnType<typeof relayThrough>,
  machineKey = machineKeys.publicKey
) =>
  createLinkFetch({ machineKey, relay })('https://machine.test/rpc/?a=1', {
    body: 'ping',
    headers: { authorization: 'Bearer secret', host: 'evil.test' },
    method: 'POST',
  })

describe('machine link', () => {
  test('carries a request and a streamed answer end to end', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    const response = await post(relayThrough(answerer))
    expect(response.status).toBe(201)
    expect(response.headers.get('x-answer')).toBe('yes')
    expect(await response.text()).toBe(
      `POST /rpc/ ${MACHINE_LINK_HOST} Bearer secret ping`
    )
  })

  test('puts frames the relay reorders back in order', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    const response = await post(
      relayThrough(answerer, (frames) => frames.toReversed())
    )
    expect(await response.text()).toContain('Bearer secret ping')
  })

  test('refuses a frame the relay changed', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    const swapped = relayThrough(
      answerer,
      ([head, ...rest]) =>
        [head ? { ...head, end: !head.end } : head, ...rest] as LinkFrame[]
    )
    await expect(post(swapped)).rejects.toThrow()
  })

  test('fails an answer the relay cut short', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    const response = await post(
      relayThrough(answerer, (frames) => frames.slice(0, -1))
    )
    await expect(response.text()).rejects.toThrow()
  })

  test('refuses a request sent again', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    const seen: LinkRequest[] = []
    await post(
      relayThrough(answerer, (frames, request) => {
        seen.push(request)
        return frames
      })
    )
    const [first] = seen
    expect(first).toBeDefined()
    await expect(
      answerer(
        first as LinkRequest,
        async () => {},
        new AbortController().signal
      )
    ).rejects.toThrow('late or repeated')
  })

  test('refuses a request from outside its time window', async () => {
    const answerer = createLinkAnswerer({
      answer: echo,
      keyPair: machineKeys,
      now: () => Date.now() + 10 * 60 * 1000,
    })
    await expect(post(relayThrough(answerer))).rejects.toThrow(
      'late or repeated'
    )
  })

  test('a machine cannot open a request sealed to another key', async () => {
    const answerer = createLinkAnswerer({ answer: echo, keyPair: machineKeys })
    await expect(
      post(relayThrough(answerer), machineLink.keyPair().publicKey)
    ).rejects.toThrow()
  })

  test('shows another code when the relay swaps the key', () => {
    const code = machineLink.code('nonce', machineKeys.publicKey)
    expect(machineLink.code('nonce', machineKeys.publicKey)).toBe(code)
    expect(machineLink.code('nonce', machineLink.keyPair().publicKey)).not.toBe(
      code
    )
  })
})
