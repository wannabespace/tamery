import { LinkKey } from '@tamery/shared/machine-link'
import { omit } from '@tamery/shared/utils'
import { Effect, Option, Schema, Semaphore } from 'effect'
import { createStore } from 'seitu'

import { Keychain } from '../storage/keychain'

const Pairing = Schema.Struct({
  browserId: Schema.String,
  key: LinkKey,
  machineId: Schema.String,
  name: Schema.String,
  secret: Schema.String,
})

export type MachinePairing = typeof Pairing.Type

const Pairings = Schema.fromJsonString(Schema.Record(Schema.String, Pairing))

export const PAIRINGS_ITEM = 'machine-pairings'

export const machinePairings = createStore<Record<string, MachinePairing>>({})

const writing = Semaphore.makeUnsafe(1)

/** WARN(security): Pairing secrets live only in the Keychain, on this iPhone only; the store is their copy in memory. */
const writePairings = (
  change: (
    all: Record<string, MachinePairing>
  ) => Record<string, MachinePairing>
) =>
  writing.withPermit(
    Effect.gen(function* write() {
      const keychain = yield* Keychain
      const next = change(machinePairings.get())
      yield* Object.keys(next).length === 0
        ? keychain.remove(PAIRINGS_ITEM)
        : keychain.set(PAIRINGS_ITEM, Schema.encodeSync(Pairings)(next))
      machinePairings.set(next)
    })
  )

export const restorePairings = Effect.andThen(Keychain, (keychain) =>
  keychain.get(PAIRINGS_ITEM)
).pipe(
  Effect.map((raw) =>
    raw === null
      ? {}
      : Option.getOrElse(Schema.decodeUnknownOption(Pairings)(raw), () => ({}))
  ),
  Effect.tap((all) => Effect.sync(() => machinePairings.set(all)))
)

// WARN(race): `isCurrent` is read under the write lock, so a pairing finishing after sign-out or its machine's removal is never stored.
export const savePairing = (
  pairing: MachinePairing,
  isCurrent: () => boolean
) =>
  writePairings((all) =>
    isCurrent() ? { ...all, [pairing.machineId]: pairing } : all
  ).pipe(
    Effect.map(
      () => machinePairings.get()[pairing.machineId]?.secret === pairing.secret
    )
  )

export const forgetPairings = writePairings(() => ({}))

// WARN(race): A late answer for a pairing this iPhone already replaced must not clear the new one.
export const clearPairing = (pairing: MachinePairing) =>
  writePairings((all) =>
    all[pairing.machineId]?.secret === pairing.secret
      ? omit(all, [pairing.machineId])
      : all
  )
