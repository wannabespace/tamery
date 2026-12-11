import { describe, expect, test } from 'bun:test'

import { Clock, Effect, Schema, Stream } from 'effect'
import { Base64 } from 'effect/encoding'

import { challenge } from './auth/challenge'
import { MachineRefused } from './errors/machine'
import type { LinkFrame, LinkRequest } from './machine-link'
import {
  LINK_VERSION,
  LinkKey,
  machineLink,
  makeLinkAnswerer,
  makeLinkFetch,
} from './machine-link'

const MACHINE_ID = '0190a1b2-0000-7000-8000-000000000001'
const machineKeys = machineLink.keyPair()
const machineKey = machineLink.encodeKey(machineKeys.publicKey)

const echo = (request: Request) =>
  Promise.resolve(
    new Response(
      new ReadableStream<Uint8Array>({
        start: async (controller) => {
          controller.enqueue(
            new TextEncoder().encode(
              `${request.method} ${new URL(request.url).pathname} ${request.headers.get('authorization')} `
            )
          )
          controller.enqueue(new Uint8Array(await request.arrayBuffer()))
          controller.close()
        },
      }),
      { headers: { 'x-answer': 'yes' }, status: 201 }
    )
  )

type Answer = (
  request: typeof LinkRequest.Type
) => Stream.Stream<typeof LinkFrame.Type, MachineRefused>

const answerer = (
  answer: (request: Request, session: string) => Promise<Response> = echo,
  keyPair = machineKeys
) => makeLinkAnswerer({ answer, keyPair, machineId: MACHINE_ID })

const HOUR_MS = 60 * 60 * 1000

const later =
  (answer: Answer, offset: () => number): Answer =>
  (request) =>
    Stream.unwrap(
      Effect.clockWith((clock) =>
        Effect.succeed(
          answer(request).pipe(
            Stream.provideService(
              Clock.Clock,
              Object.assign(Object.create(clock) as Clock.Clock, {
                currentTimeMillis: Effect.sync(
                  () => clock.currentTimeMillisUnsafe() + offset()
                ),
              })
            )
          )
        )
      )
    )

const linkFetch = (
  relay: (
    request: typeof LinkRequest.Type
  ) => Stream.Stream<typeof LinkFrame.Type, MachineRefused>,
  key = machineKey
) =>
  Effect.runSync(
    makeLinkFetch({ machineId: MACHINE_ID, machineKey: key, relay })
  )

const post = (fetch: ReturnType<typeof linkFetch>, body: BodyInit = 'ping') =>
  fetch('tamery-link://machine/rpc', {
    body,
    headers: { authorization: 'Bearer secret', host: 'evil.test' },
    method: 'POST',
  })

const failure = async (promise: Promise<unknown>) => {
  try {
    await promise
    return null
  } catch (error) {
    return error instanceof MachineRefused ? error.reason : error
  }
}

const changeCalls =
  (
    answer: Answer,
    change: (
      frames: readonly (typeof LinkFrame.Type)[]
    ) => readonly (typeof LinkFrame.Type)[]
  ): Answer =>
  (request) =>
    request.kind === 'hello'
      ? answer(request)
      : Stream.unwrap(
          Stream.runCollect(answer(request)).pipe(
            Effect.map((frames) => Stream.fromIterable(change(frames)))
          )
        )

describe('machine link', () => {
  test('carries a request and a streamed answer end to end', async () => {
    const response = await post(linkFetch(answerer()))
    expect(response.status).toBe(201)
    expect(response.headers.get('x-answer')).toBe('yes')
    expect(await response.text()).toBe('POST /rpc Bearer secret ping')
  })

  test('keeps a binary body byte for byte', async () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index)
    const response = await post(linkFetch(answerer()), bytes)
    const answered = new Uint8Array(await response.arrayBuffer())
    expect([...answered.subarray(-256)]).toEqual([...bytes])
  })

  test('sends the body of a request that keeps no `body`, as React Native’s does', async () => {
    const { Request: WebRequest } = globalThis
    globalThis.Request = class extends WebRequest {
      override readonly body = null
    }
    try {
      const response = await post(linkFetch(answerer()))
      expect(await response.text()).toBe('POST /rpc Bearer secret ping')
    } finally {
      globalThis.Request = WebRequest
    }
  })

  test('splits a large answer into frames under the relay limit', async () => {
    const big = new Uint8Array(2 * 1024 * 1024).fill(7)
    const sizes: number[] = []
    const answer = answerer(() => Promise.resolve(new Response(big)))
    const response = await post(
      linkFetch(
        changeCalls(answer, (frames) => {
          sizes.push(...frames.map(({ data }) => data.length))
          return frames
        })
      )
    )
    const body = await response.arrayBuffer()
    expect(body.byteLength).toBe(big.byteLength)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1024 * 1024)
  })

  test('puts frames the relay reorders back in order', async () => {
    const response = await post(
      linkFetch(changeCalls(answerer(), (frames) => frames.toReversed()))
    )
    expect(await response.text()).toBe('POST /rpc Bearer secret ping')
  })

  test('refuses a frame beyond the reorder window instead of buffering it', async () => {
    const reason = await failure(
      post(
        linkFetch(
          changeCalls(answerer(), (frames) =>
            frames.map((frame) => ({ ...frame, seq: frame.seq + 100 }))
          )
        )
      )
    )
    expect(reason).toBe('broken')
  })

  test('an answer the relay cuts short never passes as complete', async () => {
    const response = await post(
      linkFetch(changeCalls(answerer(), (frames) => frames.slice(0, -1)))
    )
    expect(await failure(response.text())).toBe('broken')
  })

  test('an answer the relay changes is dropped', async () => {
    const reason = await failure(
      post(
        linkFetch(
          changeCalls(answerer(), (frames) =>
            frames.map((frame) => ({ ...frame, end: !frame.end }))
          )
        )
      )
    )
    expect(reason).toBe('unverified')
  })

  test('a relay without the machine key cannot answer as the machine', async () => {
    const impostor = answerer(echo, machineLink.keyPair())
    expect(await failure(post(linkFetch(impostor)))).toBe('unverified')
  })

  test('a machine runs a sealed request once, however often the relay sends it', async () => {
    let runs = 0
    const answer = answerer((request) => {
      runs += 1
      return echo(request)
    })
    const calls: Extract<typeof LinkRequest.Type, { kind: 'call' }>[] = []
    const fetch = linkFetch((request) => {
      if (request.kind === 'call') {
        calls.push(request)
      }
      return answer(request)
    })
    const answered = await post(fetch)
    await answered.text()
    const [sent] = calls
    if (!sent) {
      throw new Error('No call was relayed')
    }
    const again = await Effect.runPromise(Stream.runCollect(answer(sent)))
    expect(runs).toBe(1)
    expect(again).toHaveLength(1)
    const respaced = Effect.runPromise(
      Stream.runCollect(answer({ ...sent, session: ` ${sent.session}` }))
    )
    expect(await failure(respaced)).toBe('session')
    expect(runs).toBe(1)
  })

  test('another machine process or a restart has no session to replay into', async () => {
    const first = answerer()
    const calls: Extract<typeof LinkRequest.Type, { kind: 'call' }>[] = []
    const answered = await post(
      linkFetch((request) => {
        if (request.kind === 'call') {
          calls.push(request)
        }
        return first(request)
      })
    )
    await answered.text()
    const [sent] = calls
    if (!sent) {
      throw new Error('No call was relayed')
    }
    const restarted = answerer()
    expect(
      await failure(Effect.runPromise(Stream.runCollect(restarted(sent))))
    ).toBe('session')
  })

  test('after a restart a request fails once, and the next one says hello again', async () => {
    let answer = answerer()
    const relayed: (typeof LinkRequest.Type)['kind'][] = []
    const fetch = linkFetch((request) => {
      relayed.push(request.kind)
      return answer(request)
    })
    const answered = await post(fetch)
    await answered.text()
    answer = answerer()
    expect(await failure(post(fetch))).toBe('session')
    const response = await post(fetch)
    expect(await response.text()).toBe('POST /rpc Bearer secret ping')
    expect(relayed).toEqual(['hello', 'call', 'call', 'hello', 'call'])
  })

  test('a session refusal the relay forges never makes the browser send the request again', async () => {
    let runs = 0
    const answer = answerer((request) => {
      runs += 1
      return echo(request)
    })
    const relayed: (typeof LinkRequest.Type)['kind'][] = []
    const fetch = linkFetch((request) => {
      relayed.push(request.kind)
      return request.kind === 'call'
        ? Stream.unwrap(
            Stream.runDrain(answer(request)).pipe(
              Effect.as(Stream.fail(MachineRefused.of('session')))
            )
          )
        : answer(request)
    })
    expect(await failure(post(fetch))).toBe('session')
    expect(runs).toBe(1)
    expect(relayed).toEqual(['hello', 'call'])
  })

  test('a request the relay replays after the machine forgot its id never runs again', async () => {
    let runs = 0
    let offset = 0
    const answer = later(
      answerer((request) => {
        runs += 1
        return echo(request)
      }),
      () => offset
    )
    const calls: Extract<typeof LinkRequest.Type, { kind: 'call' }>[] = []
    const fetch = linkFetch((request) => {
      if (request.kind === 'call') {
        calls.push(request)
      }
      return answer(request)
    })
    const answered = await post(fetch)
    await answered.text()
    const [sent] = calls
    if (!sent) {
      throw new Error('No call was relayed')
    }
    offset = 2 * HOUR_MS
    expect(
      await failure(Effect.runPromise(Stream.runCollect(answer(sent))))
    ).toBe('session')
    expect(await failure(post(fetch))).toBe('session')
    expect(calls).toHaveLength(2)
    expect(runs).toBe(1)
  })

  test('a request id from over an hour before the machine’s clock is refused', async () => {
    let runs = 0
    const answer = later(
      answerer((request) => {
        runs += 1
        return echo(request)
      }),
      () => 2 * HOUR_MS
    )
    expect(await failure(post(linkFetch(answer)))).toBe('expired')
    expect(runs).toBe(0)
  })

  test('tells the machine which session each request came in', async () => {
    const sessions: string[] = []
    const answer = answerer((request, session) => {
      sessions.push(session)
      return echo(request)
    })
    const first = linkFetch(answer)
    const one = await post(first)
    await one.text()
    const same = await post(first)
    await same.text()
    const other = await post(linkFetch(answer))
    await other.text()
    const [firstSession, sameSession, otherSession] = sessions
    expect(firstSession).toMatch(/^[0-9a-f]{64}$/u)
    expect(sameSession).toBe(firstSession)
    expect(otherSession).not.toBe(firstSession)
  })

  test('a failing handler answers 500 inside the seal, not a refusal', async () => {
    const answer = answerer(() => Promise.reject(new Error('boom')))
    const response = await post(linkFetch(answer))
    expect(response.status).toBe(500)
  })

  test('only machine RPC passes the link', async () => {
    const fetch = linkFetch(answerer())
    const reason = await failure(
      fetch('tamery-link://machine/elsewhere', { body: 'x', method: 'POST' })
    )
    expect(reason).toBeInstanceOf(Error)
  })

  test('refuses a low-order key and another version', async () => {
    const answer = answerer()
    const lowOrder = Base64.encode(new Uint8Array(32))
    const hello = (
      overrides: Partial<Extract<typeof LinkRequest.Type, { kind: 'hello' }>>
    ) =>
      failure(
        Effect.runPromise(
          Stream.runCollect(
            answer({
              key: lowOrder,
              kind: 'hello',
              relayId: '0190a1b2-0000-7000-8000-000000000002',
              v: LINK_VERSION,
              ...overrides,
            })
          )
        )
      )
    expect(await hello({})).toBe('unreadable')
    expect(await hello({ key: machineKey, v: LINK_VERSION + 1 })).toBe(
      'version'
    )
  })

  test('a key decodes only from canonical base64 of 32 bytes', () => {
    const isKey = Schema.is(LinkKey)
    const sevens = Base64.encode(new Uint8Array(32).fill(7))
    expect(isKey(sevens)).toBe(true)
    expect(isKey(`${sevens.slice(0, -2)}d=`)).toBe(false)
    expect(isKey(` ${sevens}`)).toBe(false)
    expect(isKey(sevens.slice(0, -1))).toBe(false)
    expect(isKey(Base64.encode(new Uint8Array(31)))).toBe(false)
  })
})

describe('pairing code', () => {
  const input = {
    browserNonce: 'b'.repeat(64),
    machineId: MACHINE_ID,
    machineKey,
    machineNonce: 'm'.repeat(64),
  }

  test('changes with either nonce, the key or the machine', () => {
    const code = machineLink.pairingCode(input)
    expect(code).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}-[A-Z2-9]{3}$/u)
    for (const changed of [
      { browserNonce: 'c'.repeat(64) },
      { machineNonce: 'n'.repeat(64) },
      { machineKey: machineLink.encodeKey(machineLink.keyPair().publicKey) },
      { machineId: '0190a1b2-0000-7000-8000-000000000009' },
    ]) {
      expect(machineLink.pairingCode({ ...input, ...changed })).not.toBe(code)
    }
  })

  test('known answers pin the wire format', () => {
    expect(machineLink.commitment('a'.repeat(64))).toBe(
      'd8d5bed21c55f0a015c82e8dc028148dbb5f8748a4ceeb4cb1da135571c594e8'
    )
    expect(
      machineLink.pairingCode({
        browserNonce: 'a'.repeat(64),
        machineId: MACHINE_ID,
        machineKey: Base64.encode(new Uint8Array(32).fill(7)),
        machineNonce: 'b'.repeat(64),
      })
    ).toBe('92T-MFM-24T')
    expect(challenge.getUserCode('tamery')).toBe('JYJ8-FJWF')
  })

  test('commits to the browser nonce without revealing it', () => {
    const commitment = machineLink.commitment(input.browserNonce)
    expect(commitment).toMatch(/^[0-9a-f]{64}$/u)
    expect(commitment).not.toContain(input.browserNonce)
    expect(machineLink.commitment('c'.repeat(64))).not.toBe(commitment)
  })
})
