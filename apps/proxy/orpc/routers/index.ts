import type { ProcedureDefinition, RouterClient, Schema } from '@orpc/server'
import type { LegacyRouter } from '@tamery/api/orpc/routers'
import type { Rpc, RpcGroup } from 'effect/rpc'

import type { legacyRouter } from '../../legacy'
import type { ProxyRpcs } from '../../rpcs'

interface Tags {
  query: {
    beginTransaction: 'BeginTransaction'
    cancel: 'CancelQuery'
    commitTransaction: 'CommitTransaction'
    execute: 'ExecuteQuery'
    executeTransaction: 'ExecuteTransactionQuery'
    openSession: 'OpenSession'
    rollbackTransaction: 'RollbackTransaction'
    transactionStatus: 'GetTransactionStatus'
  }
  shares: {
    check: 'CheckShare'
    info: 'GetShareInfo'
    rows: 'GetShareRows'
    unlock: 'UnlockShare'
  }
}

type Output<Tag extends string> = Rpc.Success<
  Rpc.ExtractTag<RpcGroup.Rpcs<typeof ProxyRpcs>, Tag>
>

type WithOutput<P, O> = P extends {
  '~orpc': ProcedureDefinition<infer IC, infer CC, infer I, infer _, infer EM>
}
  ? { '~orpc': ProcedureDefinition<IC, CC, I, Schema<O, O>, EM> }
  : never

type Procedures<T, Tag> = {
  [M in keyof T & keyof Tag]: WithOutput<T[M], Output<Tag[M] & string>>
}

type Router = typeof legacyRouter

interface Typed {
  query: {
    [D in keyof Router['query']]: Procedures<Router['query'][D], Tags['query']>
  }
  shares: Procedures<Router['shares'], Tags['shares']>
}

export type ORPCRouter = RouterClient<LegacyRouter<Typed>>
