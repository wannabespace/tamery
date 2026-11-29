import { queryRuntime } from '@tamery/connection/queries/executors'
import { Layer, ManagedRuntime } from 'effect'

import { Analytics } from './analytics'
import { Api } from './api'
import { Keychain } from './keychain'
import { LocalAccount } from './local-account'
import { Connections } from './machine/connections'
import { Duckdb } from './machine/duckdb'
import { Updates } from './update-check'
import { Vault } from './vault'

export const cliLayer = Layer.mergeAll(
  Analytics.layer,
  Connections.layer,
  LocalAccount.layer,
  Updates.layer
).pipe(
  Layer.provideMerge(Duckdb.layer),
  Layer.provideMerge(Api.layer),
  Layer.provideMerge(Vault.layer),
  Layer.provide(Keychain.layer)
)

// WARN: The query services are `queryRuntime`'s own, so the machine's query proxy and the CLI's commands share one set of transactions and pools.
export const runtime = ManagedRuntime.make(
  cliLayer.pipe(
    Layer.provideMerge(Layer.effectContext(queryRuntime.contextEffect))
  )
)

export type CliServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
