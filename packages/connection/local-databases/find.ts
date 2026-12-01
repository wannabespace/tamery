import { omit } from '@tamery/shared/utils'
import { Context, Effect, Layer, ManagedRuntime, Redacted, Ref } from 'effect'

import { connectionParts, HTTPS_FROM_PORT } from '../connection-parts'
import { mergeParts } from '../guess/parts'
import { connectionSecrets } from '../secrets'
import { dataGrip } from './datagrip'
import { dbeaver } from './dbeaver'
import { docker } from './docker'
import { Keychain } from './keychain'
import { pgpass, pgService } from './libpq'
import type {
  Finder,
  FoundEntry,
  LocalDatabase,
  Unlocked,
} from './local-database'
import {
  findEach,
  hasPassword,
  NOTHING_UNLOCKED,
  parse,
} from './local-database'
import { myCnf } from './my-cnf'
import { pgAdmin } from './pgadmin'
import { tablePlus } from './tableplus'

const FINDERS: Finder[] = [
  docker,
  dbeaver,
  tablePlus,
  dataGrip,
  pgAdmin,
  pgService,
  pgpass,
  myCnf,
]

const NO_PARTS = {
  database: '',
  host: '',
  https: HTTPS_FROM_PORT,
  options: '',
  password: '',
  port: '',
  provider: null,
  ssh: null,
  user: '',
}

// WARN(security): The string never carries a secret; only `unlock` hands out the password.
const localDatabase = (
  source: string,
  { name, parts, unlock = Effect.succeed(NOTHING_UNLOCKED) }: FoundEntry
): LocalDatabase[] => {
  const { password, type, ...server } = { ...NO_PARTS, ...mergeParts(parts) }
  return type && server.host
    ? [
        {
          connectionString: connectionSecrets.strip(
            connectionParts.format({ ...server, password: '', type })
          ),
          hasPassword: !!password,
          name: name || server.database || server.host,
          source,
          type,
          unlock: password
            ? Effect.succeed({
                password: Redacted.make(password),
                withheld: false,
              })
            : unlock,
        },
      ]
    : []
}

const getDatabases = ({ read, source, targets }: Finder) =>
  Effect.andThen(targets, (found) =>
    findEach(found, (target) =>
      read(target).pipe(
        Effect.andThen((entries) =>
          parse(() => entries.flatMap((entry) => localDatabase(source, entry)))
        )
      )
    )
  )

const make = Effect.gen(function* makeLocalDatabases() {
  const keychain = yield* Keychain
  // WARN(security): Keyed by what `find` returned, so the renderer can never name an arbitrary Keychain item.
  const found = yield* Ref.make<ReadonlyMap<string, LocalDatabase>>(new Map())

  return {
    find: Effect.gen(function* find() {
      const unique = new Map<string, LocalDatabase>()
      const scanned = yield* findEach(FINDERS, getDatabases).pipe(
        Effect.provideService(Keychain, keychain)
      )
      for (const database of scanned) {
        const first = unique.get(database.connectionString)
        unique.set(
          database.connectionString,
          first
            ? {
                ...first,
                hasPassword: first.hasPassword || database.hasPassword,
                unlock: Effect.gen(function* unlockFromEither() {
                  const unlocked = yield* first.unlock
                  if (hasPassword(unlocked)) {
                    return unlocked
                  }
                  const next = yield* database.unlock
                  return hasPassword(next) ? next : unlocked
                }),
              }
            : database
        )
      }
      yield* Ref.set(found, unique)
      return [...unique.values()].map((database) => omit(database, ['unlock']))
    }),
    unlock: Effect.fn(function* unlock(
      connectionString: string
    ): Effect.fn.Return<Unlocked> {
      const database = (yield* Ref.get(found)).get(connectionString)
      return database ? yield* database.unlock : NOTHING_UNLOCKED
    }),
  }
})

export class LocalDatabases extends Context.Service<
  LocalDatabases,
  Effect.Success<typeof make>
>()('connection/LocalDatabases') {
  static readonly layer = Layer.effect(this, make)
}

const runtime = ManagedRuntime.make(
  LocalDatabases.layer.pipe(Layer.provide(Keychain.layer))
)

const databases = runtime.contextEffect.pipe(
  Effect.map((context) => Context.get(context, LocalDatabases))
)

// WARN(contract): One runtime per process: `unlock` reads what `find` found, and the desktop's IPC handlers and the CLI's machine router load this module on demand.
export const localDatabases = {
  find: Effect.andThen(databases, (service) => service.find),
  unlock: (connectionString: string) =>
    Effect.andThen(databases, (service) =>
      service.unlock(connectionString)
    ).pipe(
      Effect.map(({ password, withheld }) => ({
        password: Redacted.value(password),
        withheld,
      }))
    ),
}
