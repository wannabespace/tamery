import type { Schema } from '@orpc/contract'
import type {
  InferRouterInputs,
  InferRouterOutputs,
  ProcedureDefinition,
  RouterClient,
} from '@orpc/server'

import { banner } from '~/modules/banner/routers/banner'
import * as chats from '~/modules/chat/routers/chats'
import * as chatsMessages from '~/modules/chat/routers/chats-messages'
import * as chatsMessagesParts from '~/modules/chat/routers/chats-messages-parts'
import * as connections from '~/modules/connections/routers/connections'
import * as connectionsResources from '~/modules/connections/routers/connections-resources'
import * as schemaNotes from '~/modules/connections/routers/schema-notes'
import * as connectionMachines from '~/modules/machines/routers/connection-machines'
import * as machines from '~/modules/machines/routers/machines'
import * as queries from '~/modules/queries/routers/queries'
import * as internal from '~/modules/shares/routers/internal'
import * as shares from '~/modules/shares/routers/shares'
import * as workspaces from '~/modules/workspaces/routers/workspaces'
import { hasPasskey } from '~/orpc/modules/account/has-passkey'
import { userCount } from '~/orpc/modules/account/user-count'
import * as usage from '~/orpc/modules/billing/usage'
import { contact } from '~/orpc/modules/contact/contact'
import { contactSales } from '~/orpc/modules/contact/contact-sales'
import { releases } from '~/orpc/modules/release-announcement/releases'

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

type Mutable<T> = T extends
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
    ? AsyncIteratorObject<Mutable<A>, unknown, unknown>
    : T extends readonly (infer A)[]
      ? Mutable<A>[]
      : T extends object
        ? { -readonly [K in keyof T]: Mutable<T[K]> }
        : T

type LegacyOutput<T> = Mutable<
  Exclude<T, { readonly '~effect/Deferred': unknown }>
>

type LegacyRouter<T> = T extends {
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
