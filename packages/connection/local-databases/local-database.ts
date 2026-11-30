import { readFile } from 'node:fs/promises'

import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Option, Redacted, Schema } from 'effect'

import type { GuessedParts } from '../guess/types'
import { FinderFailed } from './errors'
import type { Keychain } from './keychain'

export interface Unlocked {
  password: Redacted.Redacted
  withheld: boolean
}

export const NOTHING_UNLOCKED: Unlocked = {
  password: Redacted.make(''),
  withheld: false,
}

export const hasPassword = ({ password }: Unlocked) =>
  Redacted.value(password) !== ''

export interface LocalDatabase {
  connectionString: string
  hasPassword: boolean
  name: string
  source: string
  type: ConnectionType
  unlock: Effect.Effect<Unlocked>
}

export interface FoundEntry {
  name: string
  parts: GuessedParts
  unlock?: Effect.Effect<Unlocked>
}

export interface Finder {
  read: (target: string) => Effect.Effect<FoundEntry[], FinderFailed, Keychain>
  source: string
  targets: Effect.Effect<readonly string[], FinderFailed>
}

export const finderFailed = (cause: unknown) =>
  new FinderFailed({
    cause: Redacted.make(cause),
    message: "A local database source couldn't be read",
  })

export const readText = (file: string) =>
  Effect.tryPromise(() => readFile(file, 'utf-8')).pipe(
    Effect.mapError(finderFailed)
  )

export const readBytes = (file: string) =>
  Effect.tryPromise(() => readFile(file)).pipe(Effect.mapError(finderFailed))

export const parse = <A>(run: () => A) =>
  Effect.try(run).pipe(Effect.mapError(finderFailed))

// WARN: A source, or a target of one, that fails or throws only drops its own entries: the scan never fails with it.
export const findEach = <T, A, R>(
  items: readonly T[],
  find: (item: T) => Effect.Effect<A[], FinderFailed, R>
) =>
  Effect.forEach(
    items,
    (item) =>
      find(item).pipe(
        Effect.orElseSucceed((): A[] => []),
        Effect.catchDefect(() => Effect.succeed<A[]>([]))
      ),
    { concurrency: 'unbounded' }
  ).pipe(Effect.map((found) => found.flat()))

export const decode =
  <S extends Schema.Constraint>(schema: S) =>
  (input: unknown) =>
    Schema.decodeUnknownEffect(schema)(input).pipe(
      Effect.mapError(finderFailed)
    )

export const validEntries = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  entries: readonly unknown[]
) => {
  const decodeEntry = Schema.decodeUnknownOption(schema)
  return entries.flatMap((entry) => Option.toArray(decodeEntry(entry)))
}
