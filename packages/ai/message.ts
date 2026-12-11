import type { AgentReport } from '@tamery/shared/ai/agent-report'
import { MCP_TOOL_PREFIX } from '@tamery/shared/ai/mcp-servers'
import type {
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai/provider'
import type { DynamicToolUIPart, UIMessage } from 'ai'
import { getToolName, isStaticToolUIPart, isTextUIPart, isToolUIPart } from 'ai'
import { Array as Arr } from 'effect'

import type { ChatModelId } from './models/list'
import type { ChatEffort } from './models/settings'
import type { ChatDataParts, ChatTools } from './tools'
import { SKIPPED } from './tools'

export interface AppMessageMetadata {
  agent?: AgentReport
  capped?: boolean
  context?: number
  contextWindow?: number
  effort?: ChatEffort
  failedProviders?: FailedProvider[]
  finishedAt?: number
  model?: ChatModelId
  modelName?: string
  provider?: AnsweringProvider
  rating?: 'down' | 'up'
  startedAt?: number
  stopped?: boolean
  suggestion?: string
  tokens?: number
}

export interface FailedProvider extends AnsweringProvider {
  resetsAt?: number
  status: AiProviderStatus | null
}

export const failureReason = ({
  kind,
  status,
}: Pick<FailedProvider, 'kind' | 'status'>) => {
  // WARN(contract): Tamery's failure here is its own account upstream, never the user's credits.
  if (kind === 'tamery') {
    return 'couldn’t answer'
  }
  switch (status) {
    case 'invalid': {
      return kind === 'agent' ? 'isn’t signed in' : 'key stopped working'
    }
    case 'limited': {
      return 'hit its limit'
    }
    case 'unavailable': {
      return 'didn’t answer'
    }
    default: {
      return 'couldn’t answer'
    }
  }
}

interface AnsweringProvider {
  id: string
  kind: AiProviderKind
  name: string
}

export interface ChatCompaction {
  summary: string
  throughMessageId: string
}

export type AppUIMessage = UIMessage<
  AppMessageMetadata,
  ChatDataParts,
  ChatTools
>
export type AppMessagePart = AppUIMessage['parts'][number]

export const textFromMessage = (message: Pick<AppUIMessage, 'parts'>) =>
  message.parts
    .filter((part) => isTextUIPart(part))
    .map((part) => part.text)
    .join('\n')
    .trim()

export const isSqlRun = (message: Pick<AppUIMessage, 'parts'>) =>
  message.parts.some((part) => part.type === 'data-sql')

/** WARN(security): Another chat's agent wrote a relayed message: it is no request of the user's. */
export const isRelayed = (message: Pick<AppUIMessage, 'parts'>) =>
  message.parts.some((part) => part.type === 'data-sender')

/** WARN(security): Only a lead chat's own turn reaches another app: a subagent's or another chat's words must not leave Tamery unclicked. */
export const isLeadTurn = (data: {
  isSubagent?: boolean
  messages: Pick<AppUIMessage, 'parts' | 'role'>[]
}) => {
  const asked = data.messages.findLast(({ role }) => role === 'user')
  return !data.isSubagent && !(asked && isRelayed(asked))
}

export const isMcpToolPart = (
  part: AppMessagePart
): part is Extract<AppMessagePart, DynamicToolUIPart> & {
  toolName: `${typeof MCP_TOOL_PREFIX}${string}`
} =>
  part.type === 'dynamic-tool' &&
  !part.providerExecuted &&
  part.toolName.startsWith(MCP_TOOL_PREFIX)

/** WARN(contract): By name, so the caller rules out an agent's own call (`providerExecuted`), whose ACP kind may be `execute`. */
export const waitsForUser = (toolName: string) =>
  toolName === 'ask_user' ||
  toolName === 'delete_file' ||
  toolName === 'edit_file' ||
  toolName === 'execute' ||
  toolName === 'run_command' ||
  toolName.startsWith(MCP_TOOL_PREFIX)

export const awaitsUser = (part: AppMessagePart) =>
  isToolUIPart(part) &&
  !part.providerExecuted &&
  part.state === 'input-available' &&
  waitsForUser(getToolName(part))

export const lastMessageAwaitsUser = (parts: readonly AppMessagePart[]) =>
  parts.some(
    (part) =>
      awaitsUser(part) ||
      (isStaticToolUIPart(part) &&
        part.state === 'output-error' &&
        part.errorText === SKIPPED)
  )

/** WARN(sync): Sync with the Continue message in apps/app/src/modules/chat/session/use-chat-session.ts. */
export const isContinue = (message: Pick<AppUIMessage, 'parts'>) =>
  message.parts.length === 1 && textFromMessage(message) === 'Continue'

interface MessagePartRow {
  order: number
  part: AppMessagePart
  messageId: string
  metadata: AppMessageMetadata | null
  role: AppUIMessage['role']
}

export const messagesFromPartRows = (rows: MessagePartRow[]): AppUIMessage[] =>
  Object.values(Arr.groupBy(rows, (row) => row.messageId)).map((group) => ({
    id: group[0].messageId,
    metadata: group[0].metadata ?? undefined,
    parts: group.toSorted((a, b) => a.order - b.order).map(({ part }) => part),
    role: group[0].role,
  }))

export const mergeMessages = (
  persisted: AppUIMessage[],
  live: AppUIMessage[]
): AppUIMessage[] => {
  const liveById = new Map(live.map((message) => [message.id, message]))
  const merged = persisted.map((message) => {
    const current = liveById.get(message.id)
    return current && current.parts.length >= message.parts.length
      ? { ...current, metadata: { ...message.metadata, ...current.metadata } }
      : message
  })
  const indexById = new Map(merged.map(({ id }, index) => [id, index]))
  const leading: AppUIMessage[] = []
  const following = new Map<number, AppUIMessage[]>()
  let firstAnchor: number | null = null
  let anchor: number | null = null
  for (const message of live) {
    const index = indexById.get(message.id)
    if (index !== undefined) {
      firstAnchor ??= index
      anchor = index
    } else if (anchor === null) {
      leading.push(message)
    } else {
      following.set(anchor, [...(following.get(anchor) ?? []), message])
    }
  }
  return [
    ...merged.flatMap((message, index) => [
      ...(index === firstAnchor ? leading : []),
      message,
      ...(following.get(index) ?? []),
    ]),
    ...(firstAnchor === null ? leading : []),
  ]
}
