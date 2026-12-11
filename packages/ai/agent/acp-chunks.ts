import type {
  RequestPermissionRequest,
  SessionUpdate,
  ToolCallContent,
  ToolCallUpdate,
  ToolKind,
} from '@agentclientprotocol/sdk'
import type { UIMessageChunk } from 'ai'

export type AcpEvent =
  | { kind: 'update'; update: SessionUpdate }
  | {
      id: string
      kind: 'permission'
      toolCall: RequestPermissionRequest['toolCall']
    }
  | { approved: boolean; id: string; kind: 'decision'; toolCallId: string }

export const PLAN_TOOL = 'plan'

/** WARN(security): The longest ask either device shows; the computer running the agent declines a longer one rather than show part of it. */
export const ASK_DETAILS_LIMIT = 4000
const OUTPUT_LIMIT = 4000

export const toolKind = (kind: string | null | undefined) => {
  if (!kind) {
    return null
  }
  return TOOL_KINDS.has(kind) ? kind : 'other'
}

const TOOL_KINDS = new Set<string>([
  'delete',
  'edit',
  'execute',
  'fetch',
  'move',
  'other',
  'read',
  'search',
  'switch_mode',
  'think',
] satisfies ToolKind[])

export interface AgentToolInput {
  details: string | null
  kind: string
  title: string
}

const outputText = (content: ToolCallContent[] | null | undefined) =>
  (content ?? [])
    .flatMap((item) => {
      if (item.type === 'diff') {
        return item.path
      }
      return item.type === 'content' && item.content.type === 'text'
        ? item.content.text
        : []
    })
    .join('\n')
    .slice(0, OUTPUT_LIMIT)

export const describeAsk = ({
  content,
  locations,
  rawInput,
}: RequestPermissionRequest['toolCall']) =>
  [
    ...new Set([
      ...(locations ?? []).map(({ path }) => path),
      ...(content ?? []).flatMap((item) =>
        item.type === 'diff' ? item.path : []
      ),
    ]),
    ...(content ?? []).flatMap((item) => {
      if (item.type === 'diff') {
        return item.newText
      }
      return item.type === 'content' && item.content.type === 'text'
        ? item.content.text
        : []
    }),
    ...(rawInput === undefined ? [] : [JSON.stringify(rawInput, null, 2)]),
  ].join('\n')

const permissionDetails = (toolCall: RequestPermissionRequest['toolCall']) =>
  describeAsk(toolCall).slice(0, ASK_DETAILS_LIMIT) || null

export const createAcpChunks = () => {
  let open: { id: string; kind: 'reasoning' | 'text' } | null = null
  let parts = 0
  const calls = new Map<string, Omit<AgentToolInput, 'details'>>()
  const settled = new Set<string>()

  const close = (): UIMessageChunk[] => {
    if (!open) {
      return []
    }
    const { id, kind } = open
    open = null
    return [{ id, type: kind === 'text' ? 'text-end' : 'reasoning-end' }]
  }

  const write = (kind: 'reasoning' | 'text', delta: string) => {
    if (!delta) {
      return []
    }
    if (open?.kind === kind) {
      return [
        kind === 'text'
          ? { delta, id: open.id, type: 'text-delta' as const }
          : { delta, id: open.id, type: 'reasoning-delta' as const },
      ]
    }
    const closed = close()
    parts += 1
    const id = `${kind}-${parts}`
    open = { id, kind }
    return [
      ...closed,
      kind === 'text'
        ? { id, type: 'text-start' as const }
        : { id, type: 'reasoning-start' as const },
      kind === 'text'
        ? { delta, id, type: 'text-delta' as const }
        : { delta, id, type: 'reasoning-delta' as const },
    ]
  }

  const announce = (
    call: { title?: string | null; toolCallId: string },
    kind: string | null,
    details: string | null = null
  ): UIMessageChunk[] => {
    const known = calls.get(call.toolCallId)
    const title = call.title || known?.title || 'Tool call'
    if ((known?.title === title && !details) || settled.has(call.toolCallId)) {
      return []
    }
    const input: AgentToolInput = {
      details,
      kind: kind ?? known?.kind ?? 'other',
      title,
    }
    calls.set(call.toolCallId, input)
    return [
      ...close(),
      {
        dynamic: true,
        input,
        providerExecuted: true,
        toolCallId: call.toolCallId,
        toolName: input.kind,
        type: 'tool-input-available',
      },
    ]
  }

  const settle = (call: ToolCallUpdate): UIMessageChunk[] => {
    if (settled.has(call.toolCallId)) {
      return []
    }
    if (call.status === 'completed' || call.status === 'failed') {
      settled.add(call.toolCallId)
    }
    if (call.status === 'completed') {
      return [
        {
          dynamic: true,
          output: { text: outputText(call.content) },
          providerExecuted: true,
          toolCallId: call.toolCallId,
          type: 'tool-output-available',
        },
      ]
    }
    if (call.status === 'failed') {
      return [
        {
          dynamic: true,
          errorText: outputText(call.content) || 'Failed',
          providerExecuted: true,
          toolCallId: call.toolCallId,
          type: 'tool-output-error',
        },
      ]
    }
    return []
  }

  return {
    end: close,
    map: (event: AcpEvent): UIMessageChunk[] => {
      if (event.kind === 'permission') {
        return [
          ...announce(
            event.toolCall,
            toolKind(event.toolCall.kind),
            permissionDetails(event.toolCall)
          ),
          {
            approvalId: event.id,
            toolCallId: event.toolCall.toolCallId,
            type: 'tool-approval-request',
          },
        ]
      }
      if (event.kind === 'decision') {
        if (!event.approved) {
          settled.add(event.toolCallId)
        }
        return [
          {
            approvalId: event.id,
            approved: event.approved,
            providerExecuted: true,
            type: 'tool-approval-response',
          },
          ...(event.approved
            ? []
            : [
                {
                  toolCallId: event.toolCallId,
                  type: 'tool-output-denied' as const,
                },
              ]),
        ]
      }
      const { update } = event
      switch (update.sessionUpdate) {
        case 'agent_message_chunk': {
          return update.content.type === 'text'
            ? write('text', update.content.text)
            : []
        }
        case 'agent_thought_chunk': {
          return update.content.type === 'text'
            ? write('reasoning', update.content.text)
            : []
        }
        case 'tool_call':
        case 'tool_call_update': {
          return [...announce(update, toolKind(update.kind)), ...settle(update)]
        }
        case 'plan': {
          return [
            ...announce({ title: 'Plan', toolCallId: PLAN_TOOL }, PLAN_TOOL),
            {
              dynamic: true,
              output: { entries: update.entries },
              providerExecuted: true,
              toolCallId: PLAN_TOOL,
              type: 'tool-output-available',
            },
          ]
        }
        default: {
          return []
        }
      }
    },
  }
}
