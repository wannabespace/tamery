import { describe, expect, test } from 'bun:test'

import type { UIMessageChunk } from 'ai'
import { readUIMessageStream } from 'ai'

import type { AcpEvent } from './acp-chunks'
import { createAcpChunks, PLAN_TOOL } from './acp-chunks'

const update = (value: Extract<AcpEvent, { kind: 'update' }>['update']) =>
  ({ kind: 'update', update: value }) as const

const text = (value: string) =>
  update({
    content: { text: value, type: 'text' },
    sessionUpdate: 'agent_message_chunk',
  })

const assemble = async (list: UIMessageChunk[]) => {
  let last = null
  for await (const message of readUIMessageStream({
    stream: new ReadableStream<UIMessageChunk>({
      start: (controller) => {
        for (const chunk of list) {
          controller.enqueue(chunk)
        }
        controller.close()
      },
    }),
  })) {
    last = message
  }
  return last
}

describe('createAcpChunks', () => {
  test('a turn assembles into the parts the chat renders', async () => {
    const chunks = createAcpChunks()
    const message = await assemble([
      { type: 'start' },
      { type: 'start-step' },
      ...chunks.map(text('Hello')),
      ...chunks.map(
        update({
          kind: 'read',
          sessionUpdate: 'tool_call',
          title: 'Read README.md',
          toolCallId: 'c1',
        })
      ),
      ...chunks.map(
        update({
          sessionUpdate: 'tool_call_update',
          status: 'completed',
          toolCallId: 'c1',
        })
      ),
      ...chunks.map({
        id: 'ask-1',
        kind: 'permission',
        toolCall: { kind: 'execute', title: 'rm -rf build', toolCallId: 'c2' },
      }),
      ...chunks.map({
        approved: false,
        id: 'ask-1',
        kind: 'decision',
        toolCallId: 'c2',
      }),
      ...chunks.end(),
      { type: 'finish-step' },
      { type: 'finish' },
    ])
    expect(
      message?.parts.map((part) =>
        part.type === 'dynamic-tool'
          ? [part.toolCallId, part.state].join(':')
          : part.type
      )
    ).toEqual(['step-start', 'text', 'c1:output-available', 'c2:output-denied'])
  })
  test('streams message chunks into one text part and closes it', () => {
    const chunks = createAcpChunks()
    expect([
      ...chunks.map(text('Hel')),
      ...chunks.map(text('lo')),
      ...chunks.end(),
    ]).toEqual([
      { id: 'text-1', type: 'text-start' },
      { delta: 'Hel', id: 'text-1', type: 'text-delta' },
      { delta: 'lo', id: 'text-1', type: 'text-delta' },
      { id: 'text-1', type: 'text-end' },
    ])
  })

  test('a thought closes the open text and opens reasoning', () => {
    const chunks = createAcpChunks()
    chunks.map(text('Answer'))
    expect(
      chunks.map(
        update({
          content: { text: 'Hmm', type: 'text' },
          sessionUpdate: 'agent_thought_chunk',
        })
      )
    ).toEqual([
      { id: 'text-1', type: 'text-end' },
      { id: 'reasoning-2', type: 'reasoning-start' },
      { delta: 'Hmm', id: 'reasoning-2', type: 'reasoning-delta' },
    ])
  })

  test('an empty delta writes nothing', () => {
    const chunks = createAcpChunks()
    expect(chunks.map(text(''))).toEqual([])
    expect(
      chunks.map(
        update({
          content: { text: '', type: 'text' },
          sessionUpdate: 'agent_thought_chunk',
        })
      )
    ).toEqual([])
    expect(chunks.end()).toEqual([])
  })

  test('ignores non-text content and updates it does not show', () => {
    const chunks = createAcpChunks()
    expect(
      chunks.map(
        update({
          content: { data: 'AAAA', mimeType: 'image/png', type: 'image' },
          sessionUpdate: 'agent_message_chunk',
        })
      )
    ).toEqual([])
    expect(
      chunks.map(
        update({
          availableCommands: [],
          sessionUpdate: 'available_commands_update',
        })
      )
    ).toEqual([])
  })

  test('a kind outside the protocol shows as other', () => {
    expect(
      createAcpChunks().map({
        id: 'ask-1',
        kind: 'permission',
        toolCall: { kind: 'shell' as 'other', title: 'ls', toolCallId: 'c1' },
      })[0]
    ).toMatchObject({
      input: { details: null, kind: 'other' },
      toolName: 'other',
    })
  })

  test('a tool call becomes a provider-executed dynamic tool part', () => {
    const chunks = createAcpChunks()
    expect(
      chunks.map(
        update({
          kind: 'read',
          sessionUpdate: 'tool_call',
          status: 'pending',
          title: 'Read README.md',
          toolCallId: 'call-1',
        })
      )
    ).toEqual([
      {
        dynamic: true,
        input: { details: null, kind: 'read', title: 'Read README.md' },
        providerExecuted: true,
        toolCallId: 'call-1',
        toolName: 'read',
        type: 'tool-input-available',
      },
    ])
    expect(
      chunks.map(
        update({
          content: [
            { content: { text: '# Tamery', type: 'text' }, type: 'content' },
            { newText: 'b', oldText: 'a', path: '/tmp/a.ts', type: 'diff' },
          ],
          sessionUpdate: 'tool_call_update',
          status: 'completed',
          toolCallId: 'call-1',
        })
      )
    ).toEqual([
      {
        dynamic: true,
        output: { text: '# Tamery\n/tmp/a.ts' },
        providerExecuted: true,
        toolCallId: 'call-1',
        type: 'tool-output-available',
      },
    ])
    expect(
      chunks.map(
        update({
          sessionUpdate: 'tool_call_update',
          title: 'Renamed later',
          toolCallId: 'call-1',
        })
      )
    ).toEqual([])
  })

  test('a renamed call keeps the kind it was announced with', () => {
    const chunks = createAcpChunks()
    chunks.map(
      update({
        kind: 'read',
        sessionUpdate: 'tool_call',
        status: 'pending',
        title: 'Read',
        toolCallId: 'call-3',
      })
    )
    expect(
      chunks.map(
        update({
          sessionUpdate: 'tool_call_update',
          title: 'Read README.md',
          toolCallId: 'call-3',
        })
      )
    ).toEqual([
      {
        dynamic: true,
        input: { details: null, kind: 'read', title: 'Read README.md' },
        providerExecuted: true,
        toolCallId: 'call-3',
        toolName: 'read',
        type: 'tool-input-available',
      },
    ])
  })

  test('a failed tool call reports its error', () => {
    const chunks = createAcpChunks()
    expect(
      chunks.map(
        update({
          sessionUpdate: 'tool_call_update',
          status: 'failed',
          toolCallId: 'call-2',
        })
      )
    ).toEqual([
      {
        dynamic: true,
        input: { details: null, kind: 'other', title: 'Tool call' },
        providerExecuted: true,
        toolCallId: 'call-2',
        toolName: 'other',
        type: 'tool-input-available',
      },
      {
        dynamic: true,
        errorText: 'Failed',
        providerExecuted: true,
        toolCallId: 'call-2',
        type: 'tool-output-error',
      },
    ])
  })

  test('a plan is one part whose output follows each update', () => {
    const chunks = createAcpChunks()
    const entries = [
      { content: 'Read the schema', priority: 'high', status: 'completed' },
    ] as const
    const plan = update({ entries: [...entries], sessionUpdate: 'plan' })
    expect(chunks.map(plan)).toEqual([
      {
        dynamic: true,
        input: { details: null, kind: PLAN_TOOL, title: 'Plan' },
        providerExecuted: true,
        toolCallId: PLAN_TOOL,
        toolName: PLAN_TOOL,
        type: 'tool-input-available',
      },
      {
        dynamic: true,
        output: { entries },
        providerExecuted: true,
        toolCallId: PLAN_TOOL,
        type: 'tool-output-available',
      },
    ])
    expect(chunks.map(plan)).toHaveLength(1)
  })

  test('a permission request asks for approval on its tool part', () => {
    const chunks = createAcpChunks()
    expect(
      chunks.map({
        id: 'ask-1',
        kind: 'permission',
        toolCall: {
          kind: 'execute',
          title: 'rm -rf build',
          toolCallId: 'call-3',
        },
      })
    ).toEqual([
      {
        dynamic: true,
        input: { details: null, kind: 'execute', title: 'rm -rf build' },
        providerExecuted: true,
        toolCallId: 'call-3',
        toolName: 'execute',
        type: 'tool-input-available',
      },
      {
        approvalId: 'ask-1',
        toolCallId: 'call-3',
        type: 'tool-approval-request',
      },
    ])
  })

  test('a permission request shows what the call changes before Allow', () => {
    const chunks = createAcpChunks()
    chunks.map(
      update({
        kind: 'edit',
        sessionUpdate: 'tool_call',
        title: 'Edit config',
        toolCallId: 'call-4',
      })
    )
    const [announced] = chunks.map({
      id: 'ask-2',
      kind: 'permission',
      toolCall: {
        content: [
          { newText: 'port = 5433', path: '/app/config.toml', type: 'diff' },
        ],
        kind: 'edit',
        locations: [{ path: '/app/config.toml' }],
        rawInput: { command: 'sed -i s/5432/5433/ config.toml' },
        title: 'Edit config',
        toolCallId: 'call-4',
      },
    })
    expect(announced).toMatchObject({
      input: {
        details:
          '/app/config.toml\nport = 5433\n{\n  "command": "sed -i s/5432/5433/ config.toml"\n}',
      },
      type: 'tool-input-available',
    })
  })

  test('a declined permission denies the tool call', () => {
    const chunks = createAcpChunks()
    expect(
      chunks.map({
        approved: false,
        id: 'ask-1',
        kind: 'decision',
        toolCallId: 'call-3',
      })
    ).toEqual([
      {
        approvalId: 'ask-1',
        approved: false,
        providerExecuted: true,
        type: 'tool-approval-response',
      },
      { toolCallId: 'call-3', type: 'tool-output-denied' },
    ])
    expect(
      chunks.map(
        update({
          sessionUpdate: 'tool_call_update',
          status: 'failed',
          toolCallId: 'call-3',
        })
      )
    ).toEqual([])
    expect(
      chunks.map({
        approved: true,
        id: 'ask-2',
        kind: 'decision',
        toolCallId: 'call-4',
      })
    ).toEqual([
      {
        approvalId: 'ask-2',
        approved: true,
        providerExecuted: true,
        type: 'tool-approval-response',
      },
    ])
  })
})
