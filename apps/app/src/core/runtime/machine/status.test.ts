import { expect, mock, test } from 'bun:test'

import { MIN_MACHINE_PROTOCOL } from '@tamery/shared/machine'

import type { MachineInfo } from './errors'

const capture = mock((_event: string) => null)

mock.module('~/core/analytics/posthog', () => ({ posthog: { capture } }))
mock.module('~/core/api/query-client', () => ({ queryClient: {} }))
mock.module('~/core/runtime/runtime', () => ({ runtime: {} }))
mock.module('./pairing', () => ({
  clearMachinePairing: () => null,
  MACHINE_QUERY_KEY: 'machine',
  machinePairings: {},
}))

const { toStatus } = await import('./status')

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
