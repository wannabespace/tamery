import type {
  InferRouterInputs,
  InferRouterOutputs,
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
import * as account from '~/orpc/routers/account'
import * as ai from '~/orpc/routers/ai'

export const router = {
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

export type ORPCRouter = RouterClient<typeof router>
export type RouterOutputs = InferRouterOutputs<typeof router>
export type RouterInputs = InferRouterInputs<typeof router>
