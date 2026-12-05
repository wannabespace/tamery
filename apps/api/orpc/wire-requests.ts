const image = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', {
  type: 'image/png',
})

// WARN(contract): Payloads of calls an installed 0.99 desktop or CLI makes copy that call with every field it sends; the rest are schema samples.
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
    codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
  },
  'account.challenge.listen': {
    codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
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
    nonce: '9f2c1e7a4b6d8e0f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f',
    origin: 'https://bridge.tamery.app',
  },
  'account.machine.verify': {
    nonce: '3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f9f2c1e7a4b6d8e0f',
    origin: 'https://bridge.tamery.app',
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
  'ai.abortStream': { chatId: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d' },
  'ai.attachStream': { chatId: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d' },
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
    context: 'public.users(id uuid, email text, created_at timestamptz)',
    prefix: 'select email from users where ',
    suffix: '',
    type: 'postgres',
  },
  'ai.diagnoseConnection': {
    error: 'connect ECONNREFUSED <ip>:5432',
    hostKind: 'Local',
    options: 'sslmode=require',
    passwordSet: true,
    port: '5432',
    sshEnabled: false,
    type: 'postgres',
    userSet: true,
  },
  'ai.filters': {
    context: 'Columns: id (uuid), email (text), status (text)\nEnums: {}',
    prompt: 'active users',
  },
  'ai.fixQuery': {
    context: 'public.users(id uuid, email text)',
    editor: 'select emial from users',
    error: 'column "emial" does not exist',
    query: 'select emial from users',
    type: 'postgres',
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
    chatId: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
    connectionResourceId: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
    messages: [
      {
        id: 'hN3kQ8vX2mPz7RtY',
        parts: [{ text: 'How many users signed up this week?', type: 'text' }],
        role: 'user',
      },
    ],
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
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
    },
  ],
  'chats.update': {
    id: '80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa',
  },
  'chatsMessages.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
    },
  ],
  'chatsMessages.update': {
    id: '480ddeC3-DC10-7f31-9CFA-a738FC7cE24C',
    rating: null,
  },
  'chatsMessagesParts.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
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
    color: null,
    connectionString: 'postgres://app:secret@db.example.com:5432/app',
    createdAt: new Date('2026-11-30T12:00:00.000Z'),
    id: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f',
    isPasswordExists: true,
    label: null,
    name: 'Production',
    provider: null,
    syncType: 'cloud',
    type: 'postgres',
    updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'connections.move': {
    id: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f',
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'connections.remove': { id: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f' },
  'connections.resolve': {
    id: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f',
    updatedAt: new Date('2026-11-30T12:00:00.000Z'),
  },
  'connections.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
    },
  ],
  'connections.update': {
    color: '#3b82f6',
    connectionString: null,
    createdAt: new Date('2026-11-30T12:00:00.000Z'),
    id: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f',
    isPasswordExists: true,
    label: 'read only',
    name: 'Production',
    provider: null,
    syncType: 'cloud_without_connection_string',
    type: 'postgres',
    updatedAt: new Date('2026-11-30T12:10:00.000Z'),
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'connectionsResources.create': {
    connectionId: '019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f',
    createdAt: new Date('2026-11-30T12:00:00.000Z'),
    id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
    name: 'app',
    updatedAt: new Date('2026-11-30T12:00:00.000Z'),
  },
  'connectionsResources.remove': { id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e' },
  'connectionsResources.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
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
    id: '019ad2c4-6e54-716f-8072-9d0e1f203142',
    name: 'build-server',
    urls: ['https://build.example.com', 'http://127.0.0.1:4821'],
  },
  'machines.remove': { id: '019ad2c4-6e54-716f-8072-9d0e1f203142' },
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
    connectionResourceId: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
    createdAt: new Date('2026-11-30T12:00:00.000Z'),
    id: '019ad2c4-6d43-705e-bf61-8c9d0e1f2031',
    name: 'Weekly signups',
    query:
      "select count(*) from users where created_at > now() - interval '7 days'",
    updatedAt: new Date('2026-11-30T12:00:00.000Z'),
  },
  'queries.remove': { id: '019ad2c4-6d43-705e-bf61-8c9d0e1f2031' },
  'queries.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
    },
  ],
  'queries.update': {
    id: '019ad2c4-6d43-705e-bf61-8c9d0e1f2031',
    name: 'Signups this week',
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
      { id: 'id', type: 'uuid' },
      { id: 'email', type: 'text' },
      { id: 'status', type: 'text' },
    ],
    columns: [
      { id: 'id', kind: 'text', type: 'uuid' },
      { id: 'email', kind: 'text', type: 'text' },
    ],
    filters: [
      { column: 'status', ref: { operator: 'eq' }, values: ['active'] },
    ],
    orderBy: { email: 'ASC' },
    schema: 'public',
    table: 'users',
    connectionResourceId: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
    id: undefined,
    description: null,
    expiresAt: null,
    maxRows: 1000,
    name: 'Active users',
    refresh: 'live',
    password: null,
  },
  'usage.record': { feature: 'mcp' },
  'workspaces.acceptInvitation': {
    invitationId: 'kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA',
  },
  'workspaces.cancelInvitation': {
    invitationId: 'kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA',
  },
  'workspaces.create': { name: 'Acme' },
  'workspaces.invite': {
    email: 'dana@acme.example',
    role: 'editor',
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'workspaces.leave': { workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20' },
  'workspaces.members': { workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20' },
  'workspaces.rejectInvitation': {
    invitationId: 'kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA',
  },
  'workspaces.removeMember': {
    memberId: 'Zq8Wm3Lr6Tn1Xv4Bk9Pc2Hd7Fs5Gj0Ya',
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'workspaces.rename': {
    name: 'Acme Inc',
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
  },
  'workspaces.sync': [
    {
      id: '019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d',
      updatedAt: new Date('2026-11-30T12:00:00.000Z'),
    },
    {
      id: '019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e',
      updatedAt: new Date('2026-11-30T12:05:00.000Z'),
    },
  ],
  'workspaces.updateMemberRole': {
    memberId: 'Zq8Wm3Lr6Tn1Xv4Bk9Pc2Hd7Fs5Gj0Ya',
    role: 'admin',
    workspaceId: '019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20',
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
