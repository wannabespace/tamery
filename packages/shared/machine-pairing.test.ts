import { expect, test } from 'bun:test'

import { Effect } from 'effect'

import { challenge } from './auth/challenge'
import type { MachineId } from './machine'
import { machineKey, MIN_MACHINE_PROTOCOL } from './machine'
import { machineLink } from './machine-link'
import { pairMachine, readHello } from './machine-pairing'

const MACHINE_ID = 'm1' as MachineId
const KEY = machineLink.encodeKey(machineLink.keyPair().publicKey)
const MACHINE_NONCE = 'b'.repeat(64)

const setup = ({
  answeredBy = MACHINE_ID,
  confirmed = true,
  link = true,
  verified = true,
}: {
  answeredBy?: string
  confirmed?: boolean
  link?: boolean
  verified?: boolean | 'fails'
} = {}) => {
  const seen = {
    attested: [] as string[],
    codes: [] as string[],
    commitments: [] as string[],
    paired: [] as Record<string, unknown>[],
    revoked: [] as string[],
  }
  const run = pairMachine({
    attest: ({ nonce }) => Effect.sync(() => seen.attested.push(nonce)),
    calls: {
      OfferPairing: ({ commitment }) =>
        Effect.sync(() => {
          seen.commitments.push(commitment)
          return { machineNonce: MACHINE_NONCE }
        }),
      PairBrowser: (input) =>
        Effect.sync(() => {
          seen.paired.push(input)
          return {
            browserId: 'b1',
            info: { id: answeredBy, name: 'Work laptop' },
            secret: 'secret',
          }
        }),
    },
    confirmCode: ({ code }) =>
      Effect.sync(() => {
        seen.codes.push(code)
        return confirmed
      }),
    identify: () =>
      verified === 'fails'
        ? Effect.fail(new Error('offline'))
        : Effect.succeed(verified ? { id: 'u1' } : null),
    label: 'Tamery on iPhone',
    link: link ? { key: KEY, machineId: MACHINE_ID } : null,
    machineId: MACHINE_ID,
    onCode: (code) => seen.codes.push(code),
    owner: null,
    revoke: (secret) => Effect.sync(() => seen.revoked.push(secret)),
    url: link ? machineLink.origin(MACHINE_ID) : 'https://machine.example.com',
    userId: 'u1',
  })
  return { run: Effect.runPromise(Effect.result(run)), seen }
}

test('over the link the code comes from a nonce Tamery never sees, committed before the machine answers', async () => {
  const { run, seen } = setup()
  const result = await run
  expect(result._tag).toBe('Success')
  const [paired] = seen.paired
  const codeNonce = String(paired?.codeNonce)
  const transcript = {
    browserNonce: codeNonce,
    machineId: MACHINE_ID,
    machineKey: KEY,
    machineNonce: MACHINE_NONCE,
  }
  expect(seen.attested).toEqual([
    machineLink.attestedNonce(transcript, String(paired?.browserNonce)),
  ])
  expect(seen.attested).not.toContain(codeNonce)
  expect(seen.commitments).toEqual([machineLink.commitment(codeNonce)])
  const code = machineLink.pairingCode(transcript)
  expect(seen.codes).toEqual([code, code])
})

test('over the link a pairing the user says the machine never showed is revoked and fails', async () => {
  const { run, seen } = setup({ confirmed: false })
  const result = await run
  expect(result._tag).toBe('Failure')
  expect(String(result._tag === 'Failure' && result.failure.message)).toContain(
    'did not show this code'
  )
  expect(seen.revoked).toEqual(['secret'])
})

test('another machine answering, or one Tamery does not vouch for, never pairs', async () => {
  const other = await setup({ answeredBy: 'm2' }).run
  expect(other._tag).toBe('Failure')
  const unverified = setup({ verified: false })
  const refused = await unverified.run
  expect(refused._tag).toBe('Failure')
  expect(unverified.seen.codes).toHaveLength(1)
})

test.each([
  { answeredBy: 'm2' },
  { verified: false },
  { verified: 'fails' as const },
  { link: false, verified: false },
])(
  'a secret the machine issued is revoked when pairing fails: %p',
  async (options) => {
    const { run, seen } = setup(options)
    const result = await run
    expect(result._tag).toBe('Failure')
    expect(seen.revoked).toEqual(['secret'])
  }
)

test('a pairing that succeeds keeps its secret', async () => {
  const { run, seen } = setup()
  const result = await run
  expect(result._tag).toBe('Success')
  expect(seen.revoked).toEqual([])
})

const proven = (nonce: string) =>
  machineKey.proof(machineKey.hash('secret'), nonce)

test('a hello earns the secret only with this pairing’s proof and a current protocol', () => {
  const nonce = machineKey.nonce()
  const read = (proof: string | null, protocol = MIN_MACHINE_PROTOCOL) =>
    readHello({ proof, protocol }, { nonce, secret: 'secret' })
  expect(read(proven(nonce))).toBe('connected')
  expect(read(proven(nonce), MIN_MACHINE_PROTOCOL - 1)).toBe('outdated')
  expect(read(null)).toBe('forgotten')
  expect(read(proven(machineKey.nonce()))).toBe('unproven')
  expect(read(machineKey.proof(machineKey.hash('other'), nonce))).toBe(
    'unproven'
  )
})

test('a direct pairing shows the attested nonce’s code and asks nothing more', async () => {
  const { run, seen } = setup({ link: false })
  const result = await run
  expect(result._tag).toBe('Success')
  expect(seen.commitments).toHaveLength(0)
  expect(seen.paired[0]?.codeNonce).toBeUndefined()
  expect(seen.codes).toEqual([
    challenge.getUserCode(String(seen.paired[0]?.browserNonce)),
  ])
})
