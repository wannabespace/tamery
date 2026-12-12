import { expect, test } from 'bun:test'

import type { Api } from '@tamery/api-contract/client'
import { ApiClient } from '@tamery/api-contract/client'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { machineIdSchema, machineKey } from '@tamery/shared/machine'
import type { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import { machineLink, makeLinkAnswerer } from '@tamery/shared/machine-link'
import { Effect, Layer, Stream } from 'effect'

import {
  machineCalls,
  MachineClients,
  parseMachineUrl,
  toMachineAddress,
} from './client'
import { MachineUnreachable } from './errors'

const mainFetches: string[] = []
Object.assign(globalThis, {
  window: {
    electron: {
      machine: {
        fetch: (request: { url: string }) => {
          mainFetches.push(request.url)
          return Promise.reject(new Error('main must not carry the link'))
        },
      },
    },
  },
})

const machineId = machineIdSchema.parse('0190a1b2-0000-7000-8000-000000000001')
const pinned = machineLink.keyPair()
const pairing = {
  browserId: 'browser-a',
  linkKey: machineLink.encodeKey(pinned.publicKey),
  machineId,
  name: 'db-box',
  secret: 'secret-a',
  url: machineLink.origin(machineId),
}

const greet = (
  relay: (input: {
    machineId: string
    request: typeof LinkRequest.Type
  }) => Stream.Stream<typeof LinkFrame.Type, MachineOffline | MachineRefused>,
  address = toMachineAddress(pairing, pairing.secret)
) =>
  Effect.runPromise(
    machineCalls(address)
      .GreetMachine({ browserId: null, nonce: machineKey.nonce() })
      .pipe(
        Effect.flip,
        Effect.provide(
          MachineClients.layer.pipe(
            Layer.provide(
              // WARN(cast): The machine client calls only RelayMachine.
              Layer.succeed(ApiClient, {
                RelayMachine: relay,
              } as unknown as Api)
            )
          )
        )
      )
  )

test('a linked machine is reached only through the relay, sealed with its pinned key', async () => {
  const seen: Request[] = []
  const answer = makeLinkAnswerer({
    answer: (request) => {
      seen.push(request)
      return Promise.resolve(new Response(null, { status: 503 }))
    },
    keyPair: pinned,
    machineId,
  })
  const relayed: string[] = []
  const error = await greet(({ machineId: id, request }) => {
    relayed.push(JSON.stringify(request))
    expect(id).toBe(machineId)
    return answer(request)
  })

  expect(relayed).toHaveLength(2)
  expect(relayed.join('')).not.toContain('secret-a')
  expect(mainFetches).toEqual([])
  expect(seen).toHaveLength(1)
  expect(seen[0]?.headers.get('authorization')).toBe('Bearer secret-a')
  expect(error).toBeInstanceOf(MachineUnreachable)
  expect(error.message).not.toContain('tamery-link://')
})

test.each([new MachineOffline(), MachineRefused.of('unreadable')])(
  'a relay failure %# is a MachineUnreachable with its message',
  async (failure) => {
    const error = await greet(() => Stream.fail(failure))

    expect(error).toBeInstanceOf(MachineUnreachable)
    expect(error.message).toBe(failure.message)
  }
)

test('only a machine on this computer is reached directly', () => {
  expect(parseMachineUrl(' http://127.0.0.1:26380/ ')).toBe(
    'http://127.0.0.1:26380'
  )
  expect(parseMachineUrl('https://mac.example.com')).toBeNull()
  expect(parseMachineUrl('http://localhost:26380')).toBeNull()
  expect(parseMachineUrl('http://user:pass@127.0.0.1:26380')).toBeNull()
})
