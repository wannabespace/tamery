import type { DriverError } from '@tamery/connection/errors/errors'
import type { Effect } from 'effect'
import { Context } from 'effect'

import type { MachineFailed, MachineUnreachable } from '../machine/errors'
import type { MachinePairing } from '../machine/pairings'
import type { ProxyRefused, ProxyUnreachable } from './errors'
import type { ProxyClient } from './proxy-client'

type QueryCalls = Pick<
  typeof ProxyClient.Service,
  | 'BeginTransaction'
  | 'CancelQuery'
  | 'ExecuteQuery'
  | 'ExecuteTransactionQuery'
  | 'RollbackTransaction'
>

export type RemoteFailure =
  | DriverError
  | MachineFailed
  | MachineUnreachable
  | ProxyRefused
  | ProxyUnreachable

export type RemoteCalls = {
  readonly [Name in keyof QueryCalls]: (
    input: Parameters<QueryCalls[Name]>[0]
  ) => Effect.Effect<
    Effect.Success<ReturnType<QueryCalls[Name]>>,
    RemoteFailure
  >
}

export class MachineQueries extends Context.Service<
  MachineQueries,
  { readonly calls: (pairing: MachinePairing) => RemoteCalls }
>()('mobile/MachineQueries') {}
