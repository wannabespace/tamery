import { expect, test } from 'bun:test'

import { AI_KEY_PROVIDERS } from '@tamery/shared/ai/provider'
import { RpcDefect } from '@tamery/shared/rpc'
import { objectEntries } from '@tamery/shared/utils'
import { Schema } from 'effect'

import { AddAiProvider } from './ai/add-ai-provider'
import { ListAiProviders } from './ai/list-ai-providers'
import { SaveAgentTurn } from './chat/save-agent-turn'
import { StreamChat } from './chat/stream-chat'
import { ResolveConnection } from './connections/resolve-connection'
import { AttestMachine } from './machines/attest-machine'
import { ApiRpcs } from './rpcs'
import { ResolveShare } from './shares/resolve-share'

test('every rpc sends its defects as the constant message', () => {
  const leaking = [...ApiRpcs.requests.values()]
    .filter((rpc) => rpc.defectSchema !== RpcDefect)
    .map((rpc) => rpc._tag)
  expect(leaking).toEqual([])
})

const overJson = (schema: Schema.Codec<unknown, unknown>, value: unknown) => {
  const codec = Schema.toCodecJson(schema)
  const wire = JSON.stringify(Schema.encodeUnknownSync(codec)(value))
  return Schema.decodeUnknownSync(codec)(JSON.parse(wire))
}

test('a payload key a caller leaves undefined reaches the handler as absent', () => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  expect(
    overJson(
      ResolveConnection.payloadSchema,
      ResolveConnection.payloadSchema.make({ id, version: undefined })
    )
  ).toEqual({ id, version: undefined })
  expect(
    overJson(
      StreamChat.payloadSchema,
      StreamChat.payloadSchema.make({
        chatId: id,
        connectionResourceId: id,
        localTools: undefined,
        messages: [],
        model: undefined,
        providerId: undefined,
      })
    )
  ).toMatchObject({ chatId: id, messages: [], model: undefined })
})

const isShare = Schema.is(ResolveShare.payloadSchema)

const isNonce = (nonce: unknown) =>
  Schema.is(AttestMachine.payloadSchema)({ nonce, origin: 'https://a.b' })

test('a share token and a machine nonce take 64 hex characters, and the token null', () => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  const hex = 'aB'.repeat(32)
  for (const token of [hex, `${hex}a`, hex.slice(1), `${hex.slice(1)}g`]) {
    expect(isShare({ id, token, unlock: null })).toBe(token === hex)
    expect(isNonce(token)).toBe(token === hex)
  }
  expect(isShare({ id, token: null, unlock: null })).toBe(true)
  expect(isNonce(null)).toBe(false)
})

const chatMessages = () => [
  {
    id: 'm1',
    metadata: undefined,
    parts: [{ providerMetadata: undefined, text: 'hi', type: 'text' }],
    role: 'user',
  },
]

test('a chat message that nests undefined crosses the wire as JSON would carry it', () => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  const sent = [
    { id: 'm1', parts: [{ text: 'hi', type: 'text' }], role: 'user' },
  ]
  expect(
    overJson(
      StreamChat.payloadSchema,
      StreamChat.payloadSchema.make({
        chatId: id,
        connectionResourceId: id,
        localTools: [
          {
            name: 'files',
            serverId: id,
            tools: [
              {
                description: 'Reads a file',
                inputSchema: { properties: { path: { default: undefined } } },
                name: 'read',
                title: null,
              },
            ],
          },
        ],
        messages: chatMessages(),
      })
    )
  ).toMatchObject({
    localTools: [{ tools: [{ inputSchema: { properties: { path: {} } } }] }],
    messages: sent,
  })
  expect(
    overJson(
      SaveAgentTurn.payloadSchema,
      SaveAgentTurn.payloadSchema.make({
        chatId: id,
        connectionResourceId: id,
        messages: chatMessages(),
        providerId: id,
      })
    )
  ).toMatchObject({ messages: sent })
})

// WARN(deprecated): Tests what 0.x legacy oRPC sends; remove after 2027-01.
test('a legacy oRPC chat message keeps its nested undefined', () => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  expect(
    Schema.decodeUnknownSync(StreamChat.payloadSchema)({
      chatId: id,
      connectionResourceId: id,
      messages: chatMessages(),
    }).messages
  ).toStrictEqual(chatMessages())
})

test('an Anthropic key and a Claude Code agent stored by an earlier release still cross the wire', () => {
  const fields = {
    baseUrl: null,
    enabled: true,
    end: 'abcd',
    model: null,
    status: null,
    statusAt: null,
  }
  const rows = [
    {
      ...fields,
      agentId: null,
      family: null,
      id: '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d',
      kind: 'anthropic',
      name: null,
    },
    {
      ...fields,
      agentId: 'claude-code',
      family: 'Anthropic',
      id: '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8e',
      kind: 'agent',
      name: 'Claude Code',
    },
  ]
  expect(overJson(ListAiProviders.successSchema, rows)).toEqual(rows)
  const add = { key: 'sk-ant', kind: 'anthropic' }
  expect(overJson(AddAiProvider.payloadSchema, add)).toEqual(add)
})

test('the providers list sends only key kinds an earlier release decodes', () => {
  const earlier = Schema.is(
    Schema.Literals(['anthropic', 'google', 'openai', 'openrouter'])
  )
  expect(
    objectEntries(AI_KEY_PROVIDERS)
      .map(([kind]) => kind)
      .filter((kind) => !earlier(kind))
  ).toEqual([])
})
