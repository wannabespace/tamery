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
import { contact } from '~/modules/contact/routers/contact'
import { contactSales } from '~/modules/contact/routers/contact-sales'
import { releases } from '~/modules/release-announcement/routers/releases'

import * as account from './account'
import * as ai from './ai'
import * as connectionMachines from './connection-machines'
import * as connections from './connections'
import * as connectionsResources from './connections-resources'
import * as internal from './internal'
import * as machines from './machines'
import * as queries from './queries'
import * as schemaNotes from './schema-notes'
import * as shares from './shares'
import * as webhooks from './webhooks'
import * as workspaces from './workspaces'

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
