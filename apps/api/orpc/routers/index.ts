import type { Schema } from '@orpc/contract'
import type {
  InferRouterInputs,
  InferRouterOutputs,
  ProcedureDefinition,
  RouterClient,
} from '@orpc/server'

import { hasPasskey } from '~/orpc/modules/account/has-passkey'
import { userCount } from '~/orpc/modules/account/user-count'
import { banner } from '~/orpc/modules/banner/banner'
import * as usage from '~/orpc/modules/billing/usage'
import * as chats from '~/orpc/modules/chat/chats'
import * as chatsMessages from '~/orpc/modules/chat/chats-messages'
import * as chatsMessagesParts from '~/orpc/modules/chat/chats-messages-parts'
import * as connections from '~/orpc/modules/connections/connections'
import * as connectionsResources from '~/orpc/modules/connections/connections-resources'
import * as schemaNotes from '~/orpc/modules/connections/schema-notes'
import { contact } from '~/orpc/modules/contact/contact'
import { contactSales } from '~/orpc/modules/contact/contact-sales'
import * as connectionMachines from '~/orpc/modules/machines/connection-machines'
import * as machines from '~/orpc/modules/machines/machines'
import * as queries from '~/orpc/modules/queries/queries'
import { releases } from '~/orpc/modules/release-announcement/releases'
import * as internal from '~/orpc/modules/shares/internal'
import * as shares from '~/orpc/modules/shares/shares'
import * as workspaces from '~/orpc/modules/workspaces/workspaces'

import * as account from './account'
import * as ai from './ai'

const routes = {
  account,
  ai,
  banner,
  chats,
  chatsMessages,
  chatsMessagesParts,
  connectionMachines,
  connections,
  connectionsResources,
  contact,
  contactSales,
  hasPasskey,
  internal,
  machines,
  queries,
  releases,
  schemaNotes,
  shares,
  usage,
  userCount,
  workspaces,
}

type Mutable<T> = 0 extends 1 & T
  ? T
  : T extends
        | Date
        | bigint
        | boolean
        | number
        | string
        | symbol
        | ((...args: never[]) => unknown)
        | AsyncIteratorObject<unknown, unknown, unknown>
    ? T
    : T extends AsyncIterable<infer A>
      ? AsyncIteratorObject<Mutable<A>, unknown, unknown> & {
          return: (
            value?: unknown
          ) => Promise<IteratorResult<Mutable<A>, unknown>>
        }
      : T extends readonly (infer A)[]
        ? Mutable<A>[]
        : T extends object
          ? { -readonly [K in keyof T]: Mutable<T[K]> }
          : T

type LegacyOutput<T> = Mutable<
  Exclude<T, { readonly '~effect/Deferred': unknown }>
>

export type LegacyRouter<T> = T extends {
  '~orpc': ProcedureDefinition<
    infer IC,
    infer CC,
    infer I,
    Schema<infer O, infer OO>,
    infer EM
  >
}
  ? {
      '~orpc': ProcedureDefinition<
        IC,
        CC,
        I,
        Schema<LegacyOutput<O>, LegacyOutput<OO>>,
        EM
      >
    }
  : { [K in keyof T]: LegacyRouter<T[K]> }

// WARN(cast): Only output types change: old clients read Effect handler outputs as the plain mutable values the wire carries.
export const router = routes as unknown as LegacyRouter<typeof routes>

export type ORPCRouter = RouterClient<typeof router>
export type RouterOutputs = InferRouterOutputs<typeof router>
export type RouterInputs = InferRouterInputs<typeof router>
