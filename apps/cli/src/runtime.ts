import { queryLayer } from '@tamery/connection/queries/executors'
import { sshTunnelsLayer } from '@tamery/connection/ssh/tunnel'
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

// WARN(contract): The machine's query router and the CLI's commands must share this one set of transactions and pools.
export const runtime = ManagedRuntime.make(
  Layer.mergeAll(cliLayer, sshTunnelsLayer).pipe(Layer.provideMerge(queryLayer))
)

export type CliServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
