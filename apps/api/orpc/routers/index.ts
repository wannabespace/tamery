import type {
  InferRouterInputs,
  InferRouterOutputs,
  RouterClient,
} from '@orpc/server'

import { hasPasskey } from '~/modules/account/routers/has-passkey'
import { userCount } from '~/modules/account/routers/user-count'
import { banner } from '~/modules/banner/routers/banner'
import * as usage from '~/modules/billing/routers/usage'
import * as chats from '~/modules/chat/routers/chats'
import * as chatsMessages from '~/modules/chat/routers/chats-messages'
import * as chatsMessagesParts from '~/modules/chat/routers/chats-messages-parts'
import * as connections from '~/modules/connections/routers/connections'
import * as connectionsResources from '~/modules/connections/routers/connections-resources'
import * as schemaNotes from '~/modules/connections/routers/schema-notes'
import { contact } from '~/modules/contact/routers/contact'
import { contactSales } from '~/modules/contact/routers/contact-sales'
import * as connectionMachines from '~/modules/machines/routers/connection-machines'
import * as machines from '~/modules/machines/routers/machines'
import * as queries from '~/modules/queries/routers/queries'
import { releases } from '~/modules/release-announcement/routers/releases'
import * as internal from '~/modules/shares/routers/internal'
import * as shares from '~/modules/shares/routers/shares'
import * as workspaces from '~/modules/workspaces/routers/workspaces'

import * as account from './account'
import * as ai from './ai'
import * as webhooks from './webhooks'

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
  webhooks,
  workspaces,
}

export type ORPCRouter = RouterClient<typeof router>
export type RouterOutputs = InferRouterOutputs<typeof router>
export type RouterInputs = InferRouterInputs<typeof router>
