import type { RouterClient } from '@orpc/server'

import {
  aiPermissionsMiddleware,
  authMiddleware,
  logMiddleware,
  optionalAuthMiddleware,
  paidAiMiddleware,
  permissionsMiddleware,
} from '~/orpc-deprecated'
import {
  attachmentAsBlob,
  audioAsFile,
  imagesAsFiles,
} from '~/orpc-deprecated/adapters'
import { requirePermissionMiddleware } from '~/orpc-deprecated/permissions'
import { proxySecretMiddleware } from '~/orpc-deprecated/proxy-secret'
import { input, legacyRouter, rateLimit, route } from '~/orpc-deprecated/router'

// WARN(contract): Old clients call these paths with these middlewares in this order; `input` is where the payload is validated.
export const routes = {
  account: {
    aiProviders: {
      add: route('AddAiProvider', authMiddleware, input),
      list: route('ListAiProviders', permissionsMiddleware),
      recordAgentFailure: route('RecordAgentFailure', authMiddleware, input),
      remove: route('RemoveAiProvider', authMiddleware, input),
      reorder: route('ReorderAiProviders', authMiddleware, input),
      setEnabled: route('SetAiProviderEnabled', authMiddleware, input),
    },
    aiUsage: route('GetAiUsage', authMiddleware, input),
    challenge: {
      device: route('GetSignInDevice', authMiddleware, input),
      exchange: route('ExchangeSignInChallenge', input),
      listen: route('ListenSignInChallenge', input),
      publish: route('PublishSignInChallenge', authMiddleware, input),
    },
    credits: {
      get: route('GetCredits', authMiddleware),
      setAutoTopUp: route('SetAutoTopUp', permissionsMiddleware, input),
      topUp: route('TopUpCredits', permissionsMiddleware, input),
    },
    invoices: route('ListInvoices', authMiddleware),
    machine: {
      attest: route('AttestMachine', authMiddleware, rateLimit, input),
      verify: route('VerifyMachineAttestation', authMiddleware, input),
    },
    mcpServers: {
      add: route('AddMcpServer', authMiddleware, rateLimit, input),
      connect: route('ConnectMcpServer', authMiddleware, rateLimit, input),
      list: route('ListMcpServers', authMiddleware),
      remove: route('RemoveMcpServer', authMiddleware, input),
      setEnabled: route('SetMcpServerEnabled', authMiddleware, input),
    },
    revokeSession: route('RevokeSession', authMiddleware, input),
    safeEntries: {
      list: route('ListSafeEntries', authMiddleware),
      remove: route('RemoveSafeEntry', authMiddleware, input),
      set: route('SetSafeEntry', authMiddleware, input),
      values: route('GetSafeEntryValues', authMiddleware, input),
    },
    sessions: route('ListSessions', authMiddleware),
    subscription: {
      billingPortal: route('OpenBillingPortal', authMiddleware, input),
      list: route('ListSubscriptions', authMiddleware),
      seats: {
        add: route('AddSeat', authMiddleware, input),
        list: route('ListSeats', authMiddleware),
        remove: route('RemoveSeat', authMiddleware, input),
      },
      upgrade: route('UpgradeSubscription', authMiddleware, input),
    },
  },
  ai: {
    abortStream: route('AbortChatStream', aiPermissionsMiddleware, input),
    attachStream: route(
      'AttachChatStream',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      input
    ),
    attachment: attachmentAsBlob(
      route('GetChatAttachment', authMiddleware, input)
    ),
    callMcpTool: route(
      'CallMcpTool',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      input
    ),
    chatCost: route('GetChatCost', aiPermissionsMiddleware, input),
    chatRunning: route('IsChatRunning', aiPermissionsMiddleware, input),
    claimToolCall: route('ClaimToolCall', aiPermissionsMiddleware, input),
    compact: route(
      'CompactChat',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      paidAiMiddleware,
      input
    ),
    completeQuery: route(
      'CompleteQuery',
      permissionsMiddleware,
      rateLimit,
      input
    ),
    diagnoseConnection: route(
      'DiagnoseConnection',
      authMiddleware,
      rateLimit,
      input
    ),
    filters: route('GenerateFilters', permissionsMiddleware, rateLimit, input),
    fixQuery: route(
      'FixQuery',
      permissionsMiddleware,
      requirePermissionMiddleware('ai.query.use'),
      input,
      paidAiMiddleware
    ),
    judgeStatement: route(
      'JudgeStatement',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      rateLimit,
      paidAiMiddleware,
      input
    ),
    models: route('ListChatModels', aiPermissionsMiddleware, input),
    stream: route(
      'StreamChat',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      input,
      paidAiMiddleware
    ),
    transcribe: audioAsFile(
      route(
        'TranscribeDictation',
        aiPermissionsMiddleware,
        requirePermissionMiddleware('ai.chat.use'),
        input,
        paidAiMiddleware
      )
    ),
    updateQuery: imagesAsFiles(
      route(
        'UpdateQuery',
        permissionsMiddleware,
        requirePermissionMiddleware('ai.query.use'),
        input,
        paidAiMiddleware
      )
    ),
    webSearch: route(
      'SearchWeb',
      aiPermissionsMiddleware,
      requirePermissionMiddleware('ai.chat.use'),
      input,
      paidAiMiddleware
    ),
  },
  banner: route('GetBanner', optionalAuthMiddleware),
  chats: {
    events: route('ChatEvents', authMiddleware),
    remove: route('RemoveChat', authMiddleware, input),
    saveAgentTurn: route('SaveAgentTurn', aiPermissionsMiddleware, input),
    sync: route('SyncChats', authMiddleware, input),
    update: route('UpdateChat', aiPermissionsMiddleware, input),
  },
  chatsMessages: {
    events: route('ChatMessageEvents', authMiddleware),
    sync: route('SyncChatMessages', authMiddleware, input),
    update: route('RateChatMessage', aiPermissionsMiddleware, input),
  },
  chatsMessagesParts: {
    events: route('ChatMessagePartEvents', authMiddleware),
    sync: route('SyncChatMessageParts', authMiddleware, input),
  },
  connectionMachines: {
    create: route('CreateConnectionMachine', authMiddleware, input),
    events: route('ConnectionMachineEvents', authMiddleware),
    remove: route('RemoveConnectionMachine', authMiddleware, input),
    sync: route('SyncConnectionMachines', authMiddleware, input),
    update: route('UpdateConnectionMachine', authMiddleware, input),
  },
  connections: {
    create: route('CreateConnection', authMiddleware, input),
    events: route('ConnectionEvents', authMiddleware),
    move: route('MoveConnection', authMiddleware, input),
    remove: route('RemoveConnection', authMiddleware, input),
    resolve: route('ResolveConnection', authMiddleware, input),
    sync: route('SyncConnections', authMiddleware, input),
    update: route('UpdateConnection', authMiddleware, input),
  },
  connectionsResources: {
    create: route('CreateConnectionResource', authMiddleware, input),
    events: route('ConnectionResourceEvents', authMiddleware),
    remove: route('RemoveConnectionResource', authMiddleware, input),
    sync: route('SyncConnectionResources', authMiddleware, input),
  },
  contact: route('ContactSupport', authMiddleware, rateLimit, input),
  contactSales: route('ContactSales', optionalAuthMiddleware, rateLimit, input),
  hasPasskey: route('HasPasskey', rateLimit, input),
  internal: {
    proxy: {
      resolveConnectionString: route(
        'ResolveConnectionString',
        proxySecretMiddleware,
        authMiddleware,
        input
      ),
    },
    shares: {
      report: route('ReportShare', proxySecretMiddleware, input),
      resolve: route('ResolveShare', proxySecretMiddleware, input),
    },
  },
  machines: {
    events: route('MachineEvents', authMiddleware),
    register: route('RegisterMachine', authMiddleware, input),
    remove: route('RemoveMachine', authMiddleware, input),
    sync: route('SyncMachines', authMiddleware, input),
  },
  queries: {
    create: route('CreateSavedQuery', authMiddleware, input),
    events: route('SavedQueryEvents', authMiddleware),
    remove: route('RemoveSavedQuery', authMiddleware, input),
    sync: route('SyncSavedQueries', authMiddleware, input),
    update: route('UpdateSavedQuery', authMiddleware, input),
  },
  releases: route('ListReleases', logMiddleware),
  schemaNotes: {
    create: route('CreateSchemaNote', authMiddleware, input),
    events: route('SchemaNoteEvents', authMiddleware),
    remove: route('RemoveSchemaNote', authMiddleware, input),
    sync: route('SyncSchemaNotes', authMiddleware, input),
    update: route('UpdateSchemaNote', authMiddleware, input),
  },
  shares: {
    list: route('ListShares', authMiddleware),
    remove: route('RemoveShare', authMiddleware, input),
    save: route('SaveShare', permissionsMiddleware, input),
  },
  usage: {
    get: route('GetUsage', permissionsMiddleware),
    record: route('RecordUsage', permissionsMiddleware, input),
  },
  userCount: route('GetUserCount', logMiddleware),
  workspaces: {
    acceptInvitation: route('AcceptWorkspaceInvitation', authMiddleware, input),
    cancelInvitation: route('CancelWorkspaceInvitation', authMiddleware, input),
    create: route('CreateWorkspace', permissionsMiddleware, input),
    events: route('WorkspaceEvents', authMiddleware),
    invitations: route('ListWorkspaceInvitations', authMiddleware),
    invite: route('InviteWorkspaceMember', authMiddleware, input),
    leave: route('LeaveWorkspace', authMiddleware, input),
    members: route('ListWorkspaceMembers', authMiddleware, input),
    rejectInvitation: route('RejectWorkspaceInvitation', authMiddleware, input),
    removeMember: route('RemoveWorkspaceMember', authMiddleware, input),
    rename: route('RenameWorkspace', authMiddleware, input),
    sync: route('SyncWorkspaces', authMiddleware, input),
    updateMemberRole: route('UpdateWorkspaceMemberRole', authMiddleware, input),
  },
}

export const router = legacyRouter(routes)

export type ORPCRouter = RouterClient<typeof router>
