import { expect, mock, test } from 'bun:test'

import { QueryClient } from '@tanstack/react-query'
import { Effect } from 'effect'

import type { MachinePairing } from '~/core/runtime/machine/pairing'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 0, throwOnError: true } },
})
const pairing = (machineId: string, linkKey?: string) =>
  ({
    browserId: `browser-${machineId}`,
    linkKey,
    machineId,
    name: machineId,
    secret: 'secret',
    url: `https://${machineId}.test`,
  }) as MachinePairing
const pairings = {
  asleep: pairing('asleep', 'link-asleep'),
  awake: pairing('awake', 'link-awake'),
  direct: pairing('direct'),
}
const asked: string[] = []
Object.assign(globalThis, { window: {} })

mock.module('~/core/api/query-client', () => ({ queryClient }))
mock.module('~/core/api/rpc', () => ({ rpc: {} }))
mock.module('~/core/runtime/runtime', () => ({
  runtime: { runPromise: Effect.runPromise },
}))
mock.module('~/core/runtime/machine/machine', () => ({
  machine: {
    client: ({ machineId }: MachinePairing) => ({
      ListMachineAgents: () =>
        Effect.suspend(() => {
          asked.push(machineId)
          return machineId === 'asleep'
            ? Effect.fail(new Error('The machine is offline.'))
            : Effect.succeed(['claude'])
        }),
    }),
  },
}))
mock.module('~/core/runtime/machine/pairing', () => ({
  getThisMachineId: () => null,
  MACHINE_QUERY_KEY: 'machine',
  machinePairings: { get: () => pairings },
  useThisMachineId: () => null,
}))

const { findAgentPlaces, machineAgentsQuery } = await import('./agents')

test('a paired computer that does not answer only leaves its agents out, never throws into the chat or settings', async () => {
  const places = await Effect.runPromise(findAgentPlaces)

  expect([...places]).toEqual([
    ['claude', { kind: 'machine', pairing: pairings.awake }],
  ])
  const failed = queryClient
    .getQueryCache()
    .find({ queryKey: machineAgentsQuery(pairings.asleep).queryKey })
  expect(failed?.state.status).toBe('error')
  expect(
    queryClient.defaultQueryOptions(machineAgentsQuery(pairings.asleep))
      .throwOnError
  ).toBe(false)
})

test('a computer reached at its address is never asked for agents', () => {
  expect(asked).not.toContain('direct')
})
