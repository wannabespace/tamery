import type { Schema } from '@orpc/contract'
import type { ProcedureDefinition, RouterClient } from '@orpc/server'
import type { LegacyRouter } from '@tamery/api/orpc/routers'
import type { Rpc, RpcGroup } from 'effect/rpc'

import type { legacyRouter } from './legacy'
import type { MachineRpcs } from './rpcs'

interface QueryTags {
  beginTransaction: 'BeginTransaction'
  cancel: 'CancelQuery'
  commitTransaction: 'CommitTransaction'
  execute: 'ExecuteQuery'
  executeTransaction: 'ExecuteTransactionQuery'
  openSession: 'OpenSession'
  rollbackTransaction: 'RollbackTransaction'
  transactionStatus: 'GetTransactionStatus'
}

type Output<Tag extends string> = Rpc.Success<
  Rpc.ExtractTag<RpcGroup.Rpcs<typeof MachineRpcs>, Tag>
>

type WithOutput<P, O> = P extends {
  '~orpc': ProcedureDefinition<infer IC, infer CC, infer I, infer _, infer EM>
}
  ? { '~orpc': ProcedureDefinition<IC, CC, I, Schema<O, O>, EM> }
  : never

type Query = (typeof legacyRouter)['query']

type Typed = Omit<typeof legacyRouter, 'query'> & {
  query: {
    [D in keyof Query]: {
      [M in keyof Query[D] & keyof QueryTags]: WithOutput<
        Query[D][M],
        Output<QueryTags[M]>
      >
    }
  }
}

export type MachineRouter = RouterClient<LegacyRouter<Typed>>
