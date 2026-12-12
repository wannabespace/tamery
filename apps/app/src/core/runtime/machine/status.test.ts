import { expect, mock, test } from 'bun:test'

import { MIN_MACHINE_PROTOCOL } from '@tamery/shared/machine'
import { Effect } from 'effect'

import { isLoopbackUrl } from './client'
import type { MachineInfo } from './errors'
import { MachineForgotten } from './errors'
import type { MachinePairing } from './pairing'

const capture = mock((_event: string) => null)
const cleared = mock((_pairing: MachinePairing) => null)
const greeted: string[] = []
const direct: MachinePairing = {
  browserId: 'browser-a',
  machineId: 'machine' as MachinePairing['machineId'],
  name: 'Laptop',
  secret: 'secret-a',
  url: 'https://mac.example.com',
}

mock.module('sonner', () => ({ toast: { error: () => null } }))
mock.module('~/core/analytics/posthog', () => ({ posthog: { capture } }))
mock.module('~/core/api/query-client', () => ({ queryClient: {} }))
mock.module('~/core/runtime/runtime', () => ({
  runtime: { runPromise: Effect.runPromise },
}))
mock.module('./client', () => ({
  isLoopbackUrl,
  machineCalls: ({ url }: { url: string }) => ({
    GreetMachine: () => Effect.sync(() => greeted.push(url)),
  }),
  toMachineAddress: (pairing: MachinePairing) => pairing,
}))
mock.module('./pairing', () => ({
  clearMachinePairing: cleared,
  MACHINE_QUERY_KEY: 'machine',
  machinePairings: { get: () => ({ [direct.machineId]: direct }) },
}))

const { statusQueryOptions, toStatus } = await import('./status')

const infoAt = (protocol: number): MachineInfo => ({
  id: 'machine',
  installer: 'npm',
  latestVersion: null,
  name: 'Laptop',
  protocol,
  version: '1.0.0',
})

test('a machine below the oldest protocol the app runs on is outdated and reported once', () => {
  expect(toStatus(infoAt(MIN_MACHINE_PROTOCOL - 1)).state).toBe('outdated')
  expect(toStatus(infoAt(MIN_MACHINE_PROTOCOL - 1)).state).toBe('outdated')
  expect(capture.mock.calls).toEqual([['machine_outdated']])
})

test('a machine on or above the oldest protocol the app runs on is connected', () => {
  expect(toStatus(infoAt(MIN_MACHINE_PROTOCOL)).state).toBe('connected')
  expect(toStatus(infoAt(MIN_MACHINE_PROTOCOL + 1)).state).toBe('connected')
})

test('a pairing at a machine’s own https:// address is forgotten without contacting it', async () => {
  const { queryFn } = statusQueryOptions(direct)
  // WARN(cast): The query function reads only its signal.
  const check = queryFn as (context: {
    signal: AbortSignal
  }) => Promise<unknown>

  expect(
    check({ signal: new AbortController().signal })
  ).rejects.toBeInstanceOf(MachineForgotten)
  await Bun.sleep(0)
  expect(greeted).toEqual([])
  expect(cleared).toHaveBeenCalledWith(direct)
})
