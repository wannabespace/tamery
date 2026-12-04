import { expect, test } from 'bun:test'

import { RpcDefect } from '@tamery/shared/rpc'

import { ApiRpcs } from './rpcs'

test('every rpc sends its defects as the constant message', () => {
  const leaking = [...ApiRpcs.requests.values()]
    .filter((rpc) => rpc.defectSchema !== RpcDefect)
    .map((rpc) => rpc._tag)
  expect(leaking).toEqual([])
})
