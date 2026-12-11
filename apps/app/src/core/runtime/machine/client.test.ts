import { expect, test } from 'bun:test'

import type { Api } from '@tamery/api-contract/client'
import { ApiClient } from '@tamery/api-contract/client'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { machineIdSchema, machineKey } from '@tamery/shared/machine'
import type { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import {
  createLinkAnswerer,
  MACHINE_LINK_HOST,
  machineLink,
  machineLinkOrigin,
} from '@tamery/shared/machine-link'
import { Effect, Layer, Stream } from 'effect'

import { machineCalls, MachineClients, toMachineAddress } from './client'
import { MachineUnreachable } from './errors'

Object.assign(globalThis, { window: {} })

const machineId = machineIdSchema.parse('0190a1b2-0000-7000-8000-000000000001')
const pinned = machineLink.keyPair()
const pairing = {
  browserId: 'browser-a',
  linkKey: machineLink.encodeKey(pinned.publicKey),
  machineId,
  name: 'db-box',
  secret: 'secret-a',
  url: machineLinkOrigin(machineId),
}

const greet = (
  relay: (input: {
    machineId: string
    request: LinkRequest
  }) => Stream.Stream<LinkFrame, MachineOffline | MachineRefused>
) =>
  Effect.runPromise(
    machineCalls(toMachineAddress(pairing, pairing.secret))
      .GreetMachine({ browserId: null, nonce: machineKey.nonce() })
      .pipe(
        Effect.flip,
        Effect.provide(
          MachineClients.layer.pipe(
            Layer.provide(
              // WARN(cast): The machine client calls only these two.
              Layer.succeed(ApiClient, {
                GetMachineLink: () =>
                  Effect.succeed({
                    publicKey: machineLink.encodeKey(
                      machineLink.keyPair().publicKey
                    ),
                  }),
                RelayMachine: relay,
              } as unknown as Api)
            )
          )
        )
      )
  )

test('a linked machine is reached through the relay with its pinned key', async () => {
  const seen: Request[] = []
  const answer = createLinkAnswerer({
    answer: (request) => {
      seen.push(request)
      return Promise.resolve(new Response(null, { status: 503 }))
    },
    keyPair: pinned,
  })
  const relayed: string[] = []
  const error = await greet(({ machineId: id, request }) => {
    relayed.push(id)
    return Stream.unwrap(
      Effect.promise(async () => {
        const frames: LinkFrame[] = []
        await answer(
          request,
          (frame) => {
            frames.push(frame)
            return Promise.resolve()
          },
          new AbortController().signal
        )
        return Stream.fromIterable(frames)
      })
    )
  })

  expect(relayed).toEqual([machineId])
  expect(seen).toHaveLength(1)
  expect(seen[0]?.headers.get('host')).toBe(MACHINE_LINK_HOST)
  expect(seen[0]?.headers.get('authorization')).toBe('Bearer secret-a')
  expect(error).toBeInstanceOf(MachineUnreachable)
  expect(error.message).not.toContain('tamery-link://')
})

test.each([new MachineOffline(), new MachineRefused()])(
  'a relay failure %# is a MachineUnreachable with its message',
  async (failure) => {
    const error = await greet(() => Stream.fail(failure))

    expect(error).toBeInstanceOf(MachineUnreachable)
    expect(error.message).toBe(failure.message)
  }
)
