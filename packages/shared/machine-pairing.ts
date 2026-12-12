import { Effect } from 'effect'

import { challenge } from './auth/challenge'
import { PairingFailed } from './errors/machine'
import type { MachineId } from './machine'
import { machineKey, MIN_MACHINE_PROTOCOL } from './machine'
import { machineLink } from './machine-link'

export interface MachineLinkTarget {
  readonly key: string
  readonly machineId: MachineId
}

interface Attestation {
  nonce: string
  origin: string
}

interface PairingCalls<Info, E, R> {
  readonly OfferPairing: (input: {
    commitment: string
  }) => Effect.Effect<{ readonly machineNonce: string }, E, R>
  readonly PairBrowser: (input: {
    browserNonce: string
    codeNonce?: string
    label: string
    nonce: string
    userId: string
  }) => Effect.Effect<
    {
      readonly browserId: string
      readonly info: Info
      readonly secret: string
    },
    E,
    R
  >
}

/** WARN(security): Only a machine whose proof matches this pairing's secret may get it; `null` means it no longer knows this device. */
export const readHello = (
  { proof, protocol }: { proof: string | null; protocol: number },
  { nonce, secret }: { nonce: string; secret: string }
) => {
  if (proof === null) {
    return 'forgotten'
  }
  if (proof !== machineKey.proof(machineKey.hash(secret), nonce)) {
    return 'unproven'
  }
  return protocol >= MIN_MACHINE_PROTOCOL ? 'connected' : 'outdated'
}

/** WARN(security): Over the link the code and both attestations bind the key this pairing pins, so a key the relay swapped shows another code and fails Tamery's check. */
export const pairMachine = Effect.fn(function* pairMachine<
  Info extends { readonly id: string; readonly name: string },
  E,
  R,
  TE,
>({
  attest,
  calls,
  confirmCode,
  identify,
  label,
  link,
  machineId,
  onCode,
  owner,
  revoke,
  url,
  userId,
}: {
  attest: (attestation: Attestation) => Effect.Effect<unknown, TE>
  calls: PairingCalls<Info, E, R>
  confirmCode: (question: {
    code: string
    name: string
  }) => Effect.Effect<boolean>
  identify: (
    attestation: Attestation
  ) => Effect.Effect<{ readonly id: string } | null, TE>
  label: string
  link: MachineLinkTarget | null
  machineId: MachineId
  onCode: (code: string) => void
  owner: { readonly id: string } | null
  revoke: (secret: string) => Effect.Effect<unknown, unknown, R>
  url: string
  userId: string
}) {
  const browserNonce = machineKey.nonce()
  // WARN(security): Over the link the code takes its own nonce, which Tamery never sees, so the relay learns it only once the machine's nonce is fixed.
  const codeNonce = machineKey.nonce()
  const transcript = link
    ? {
        browserNonce: codeNonce,
        machineId,
        machineKey: link.key,
        machineNonce: (yield* calls.OfferPairing({
          commitment: machineLink.commitment(codeNonce),
        })).machineNonce,
      }
    : null
  const bind = (attested: string) =>
    transcript ? machineLink.attestedNonce(transcript, attested) : attested
  const code = transcript
    ? machineLink.pairingCode(transcript)
    : challenge.getUserCode(browserNonce)
  if (!owner) {
    onCode(code)
  }
  // WARN(security): Both nonces name the URL this browser calls: a machine reached through a relay at another one attests its own.
  yield* attest({ nonce: bind(browserNonce), origin: url })
  const nonce = machineKey.nonce()
  const paired = yield* calls.PairBrowser({
    browserNonce,
    ...(link && { codeNonce }),
    label,
    nonce,
    userId,
  })
  // WARN(security): The machine issued a secret already: every way out but success revokes it, or it stays valid on a machine this device never kept.
  return yield* Effect.gen(function* checkPairing() {
    if (paired.info.id !== machineId) {
      return yield* new PairingFailed({
        message: 'Another machine answered than the one you picked.',
      })
    }
    const attester = yield* identify({ nonce: bind(nonce), origin: url })
    // WARN(security): The machine's own account check proves nothing, since any server can pass it: only Tamery knows whom the machine signed in as.
    if (attester?.id !== (owner?.id ?? userId)) {
      return yield* new PairingFailed({
        message: owner
          ? 'This computer is not signed in to its owner’s Tamery account.'
          : 'This machine is not signed in to your Tamery account, or answered from another address.',
      })
    }
    const confirmed =
      !link ||
      owner !== null ||
      (yield* confirmCode({ code, name: paired.info.name }))
    if (!confirmed) {
      return yield* new PairingFailed({
        message:
          'The machine did not show this code, so this device did not connect: someone may be between them. Connect again and allow it only if both show the same code.',
      })
    }
    return paired
  }).pipe(Effect.onError(() => Effect.ignoreCause(revoke(paired.secret))))
})
