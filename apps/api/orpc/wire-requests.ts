const image = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', {
  type: 'image/png',
})

export const LEGACY_REQUESTS: Record<string, unknown> = {
  'account.aiProviders.add': {
    key: 'sm蜀',
    kind: 'openrouter',
  },
  'account.aiProviders.recordAgentFailure': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    startedAt: 6.5634587383668035e-84,
    status: 'unavailable',
  },
  'account.aiProviders.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'account.aiProviders.reorder': {
    ids: [
      '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      'aAd4398B-Eea2-751F-93F5-8cEdffBf96BF',
      '37Ff6AAc-a0ac-7DAe-BBc8-Dc42964cc9e4',
    ],
  },
  'account.aiProviders.setEnabled': {
    enabled: false,
    id: '7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e',
  },
  'account.aiUsage': {},
  'account.challenge.device': {
    codeChallenge: '\t',
  },
  'account.challenge.exchange': {
    codeChallenge: '\t',
    verifier: '\n',
  },
  'account.challenge.listen': {
    codeChallenge: '\t',
  },
  'account.challenge.publish': {
    codeChallenge: '\t',
  },
  'account.credits.setAutoTopUp': {
    enabled: true,
  },
  'account.credits.topUp': {
    amount: 424,
    cancelUrl: '!',
    successUrl: '*',
  },
  'account.machine.attest': {
    nonce: '8a08DEbc697bDA2f316bC9BaFEd6a88dC05c94143D4eBfeae3c4980FAdb627e4',
    origin: 'I:]',
  },
  'account.machine.verify': {
    nonce: '8a08DEbc697bDA2f316bC9BaFEd6a88dC05c94143D4eBfeae3c4980FAdb627e4',
    origin: 'I:]',
  },
  'account.mcpServers.add': {
    headers: [],
    name: '6',
    url: 'T',
  },
  'account.mcpServers.connect': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'account.mcpServers.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'account.mcpServers.setEnabled': {
    enabled: false,
    id: '7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e',
  },
  'account.revokeSession': {
    id: '\t',
  },
  'account.safeEntries.remove': {
    name: '7',
  },
  'account.safeEntries.set': {
    name: '-1',
    replace: true,
    value: 'toString',
  },
  'account.safeEntries.values': {
    names: [],
  },
  'account.subscription.billingPortal': {
    changePlan: false,
    returnUrl: '\n',
  },
  'account.subscription.seats.add': {
    email: 'B@N.Au',
  },
  'account.subscription.seats.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'account.subscription.upgrade': {
    cancelUrl: '\t',
    isYearly: false,
    plan: 'pro',
    successUrl: 'uSt',
  },
  'ai.abortStream': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'ai.attachStream': {
    chatId: '7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e',
  },
  'ai.attachment': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    id: 'FaAd4398-BEea-7251-a73F-58cEdffBf96B',
  },
  'ai.callMcpTool': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    toolCallId: '',
  },
  'ai.chatCost': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'ai.chatRunning': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'ai.claimToolCall': {
    byUser: false,
    chatId: '7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e',
    toolCallId: 'O',
    toolName: '😀',
    windowId: 'ccABbDCB-1035-71e1-90a7-353Bb1F986F8',
  },
  'ai.compact': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'ai.completeQuery': {
    context: '\t',
    prefix: '\n',
    suffix: 'uSt',
    type: 'postgres',
  },
  'ai.diagnoseConnection': {
    error: '\t',
    hostKind: '\n',
    options: 'uSt',
    passwordSet: true,
    port: '',
    sshEnabled: false,
    type: 'mysql',
    userSet: false,
  },
  'ai.filters': {
    context: '\t',
    prompt: '\n',
  },
  'ai.fixQuery': {
    context: '\t',
    editor: '\n',
    error: 'uSt',
    query: '😀',
    type: 'mssql',
  },
  'ai.judgeStatement': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    toolCallId: '',
  },
  'ai.models': {
    agentIds: [
      '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      'aAd4398B-Eea2-751F-93F5-8cEdffBf96BF',
      '37Ff6AAc-a0ac-7DAe-BBc8-Dc42964cc9e4',
    ],
  },
  'ai.stream': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    connectionResourceId: 'FaAd4398-BEea-7251-a73F-58cEdffBf96B',
    messages: [],
  },
  'ai.webSearch': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    query: 'e',
  },
  'chats.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'chats.saveAgentTurn': {
    chatId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    connectionResourceId: 'FaAd4398-BEea-7251-a73F-58cEdffBf96B',
    messages: [1.797693134862314e308],
    providerId: 'Ff6AAca0-acDA-7eCB-a8Dc-42964cc9e456',
  },
  'chats.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'chats.update': {
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'chatsMessages.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'chatsMessages.update': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    rating: null,
  },
  'chatsMessagesParts.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'connectionMachines.create': {
    connectionId: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
    machineId: '00000000-0000-0000-0000-000000000000',
  },
  'connectionMachines.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'connectionMachines.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'connectionMachines.update': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    machineId: '4BeccABb-DCB1-7035-8e16-0a7353Bb1F98',
  },
  'connections.create': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    isPasswordExists: false,
    name: '',
    syncType: 'cloud_without_secrets',
    type: 'clickhouse',
  },
  'connections.move': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    workspaceId: 'FaAd4398-BEea-7251-a73F-58cEdffBf96B',
  },
  'connections.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'connections.resolve': {
    id: '7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e',
  },
  'connections.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'connections.update': {
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'connectionsResources.create': {
    connectionId: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'connectionsResources.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'connectionsResources.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  contact: {
    message: '\t',
  },
  contactSales: {
    email: 'B@N.Au',
    message: 'y',
  },
  hasPasskey: {
    email: 'B@N.Au',
  },
  'internal.proxy.resolveConnectionString': {
    resourceId: '\n',
  },
  'internal.shares.report': {
    failing: false,
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'internal.shares.resolve': {
    id: '7caB0952-Ff63-8d6c-aFcF-Fdb1Fef7E1e4',
    token: null,
    unlock: null,
  },
  'machines.register': {
    id: 'f732Db78-0f90-71AD-A90C-3F4aE14796f7',
    name: '😀',
    urls: [],
  },
  'machines.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'machines.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'queries.create': {
    connectionResourceId: '7caB0952-Ff63-8d6c-aFcF-Fdb1Fef7E1e4',
    name: 'x',
    query: '',
  },
  'queries.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'queries.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'queries.update': {
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'schemaNotes.create': {
    connectionResourceId: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
    note: '',
  },
  'schemaNotes.remove': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'schemaNotes.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'schemaNotes.update': {
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'shares.remove': {
    id: '7caB0952-Ff63-8d6c-aFcF-Fdb1Fef7E1e4',
  },
  'shares.save': {
    columnTypes: [
      {
        id: '9_',
        type: '%^K',
      },
      {
        id: ' ',
        type: '\t',
      },
      {
        id: '',
        type: '0',
      },
    ],
    columns: [
      {
        id: 'Lkg',
        kind: 'json',
        type: '*Ud',
      },
    ],
    filters: [
      {
        column: '😀',
        ref: {
          operator: 'isNull',
        },
        values: [{}],
      },
    ],
    orderBy: {
      '-1': 'ASC',
      ';Db': 'ASC',
      'd:j': 'ASC',
    },
    schema: '',
    table: '',
    connectionResourceId: 'FffFffFf-fFFF-FfFf-ffFf-ffFfffffffff',
    description: null,
    expiresAt: new Date('2026-11-30T12:00:00.000Z'),
    maxRows: 5544,
    name: "fK'",
    refresh: 'live',
  },
  'usage.record': {
    feature: 'mcp',
  },
  'workspaces.acceptInvitation': {
    invitationId: '\t',
  },
  'workspaces.cancelInvitation': {
    invitationId: '\t',
  },
  'workspaces.create': {
    name: '\t',
  },
  'workspaces.invite': {
    email: 'B@N.Au',
    role: 'editor',
    workspaceId: '0952Ff63-ed6c-7cFc-aFdb-1Fef7E1e4Bec',
  },
  'workspaces.leave': {
    workspaceId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'workspaces.members': {
    workspaceId: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
  },
  'workspaces.rejectInvitation': {
    invitationId: '\t',
  },
  'workspaces.removeMember': {
    memberId: '\t',
    workspaceId: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
  },
  'workspaces.rename': {
    name: '\t',
    workspaceId: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
  },
  'workspaces.sync': [
    {
      id: '80ddeC3D-C10f-7314-BFAa-738FC7cE24CF',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'eccABbDC-B103-751e-860a-7353Bb1F986F',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: 'f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
  ],
  'workspaces.updateMemberRole': {
    memberId: '\t',
    role: 'admin',
    workspaceId: 'caB0952F-f63e-7d6c-aFcF-Fdb1Fef7E1e4',
  },
  'ai.transcribe': {
    audio: new File([new Uint8Array([26, 69, 223, 163])], 'dictation.webm', {
      type: 'audio/webm',
    }),
  },
  'ai.updateQuery': {
    context: 'users(id, name)',
    editor: 'select 1',
    images: [image],
    prompt: 'count the users',
    query: 'select 1',
    type: 'postgres',
  },
}
