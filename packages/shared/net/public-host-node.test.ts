import { expect, test } from 'bun:test'

import { getPublicAddress } from './public-host-node'

test.each([
  '::7f00:1',
  '::a9fe:a9fe',
  '64:ff9b:1::a9fe:a9fe',
  'fec0::1',
  '::1',
  '169.254.169.254',
])('%s is never public', async (address) => {
  expect(await getPublicAddress(address)).toBeNull()
})

test('a public address stays public', async () => {
  expect(await getPublicAddress('2606:4700:4700::1111')).not.toBeNull()
})
