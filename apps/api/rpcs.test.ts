import { expect, test } from 'bun:test'

import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { SaveAgentTurn } from './modules/chat/rpcs/save-agent-turn'
import { StreamChat } from './modules/chat/rpcs/stream-chat'
import { ResolveConnection } from './modules/connections/rpcs/resolve-connection'
import { ApiRpcs } from './rpcs'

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
