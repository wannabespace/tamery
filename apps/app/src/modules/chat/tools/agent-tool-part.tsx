import {
  CheckListIcon,
  CommandLineIcon,
  Delete02Icon,
  Edit02Icon,
  FileSearchIcon,
  GlobalSearchIcon,
  Search01Icon,
  Wrench01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AgentToolInput } from '@tamery/ai/agent/acp-chunks'
import { PLAN_TOOL } from '@tamery/ai/agent/acp-chunks'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { Response } from '@tamery/ui/components/response'
import type { DynamicToolUIPart } from 'ai'
import { useSubscription } from 'seitu/react'

import { remoteAsks } from '../agent/agent-transport'
import { AgentApproval } from '../approval/agent-approval'
import { ChatDisclosure } from '../messages/chat-disclosure'
import { MODEL_DISALLOWED_ELEMENTS } from '../messages/model-elements'
import { ToolCard, ToolCardHeader } from './tool-card'
import { getOwnField } from './utils'

const ICONS: Record<string, typeof Wrench01Icon> = {
  delete: Delete02Icon,
  edit: Edit02Icon,
  execute: CommandLineIcon,
  fetch: GlobalSearchIcon,
  [PLAN_TOOL]: CheckListIcon,
  read: FileSearchIcon,
  search: Search01Icon,
}

/** WARN(security): Parts come from the agent the user ran, through the chunks `createAcpChunks` builds; read their fields defensively. */
const getInput = (part: DynamicToolUIPart): AgentToolInput => {
  const field = (key: string) => {
    const value = getOwnField(part.input, key)
    return typeof value === 'string' ? value : null
  }
  return {
    details: field('details'),
    kind: field('kind') ?? 'other',
    title: field('title') ?? 'Tool call',
  }
}

const getOutput = (part: DynamicToolUIPart) => {
  if (part.state !== 'output-available' || !part.output) {
    return null
  }
  const output: unknown = part.output
  if (typeof output !== 'object' || output === null) {
    return null
  }
  if ('entries' in output && Array.isArray(output.entries)) {
    return output.entries
      .map(
        (entry: { content?: unknown; status?: unknown }) =>
          `- [${entry.status === 'completed' ? 'x' : ' '}] ${String(entry.content)}`
      )
      .join('\n')
  }
  return 'text' in output && typeof output.text === 'string' && output.text
    ? output.text
    : null
}

const getStatus = (part: DynamicToolUIPart, running: boolean) => {
  if (part.state === 'output-denied') {
    return <span className="text-muted-foreground">Declined</span>
  }
  if (part.state === 'output-error') {
    return <span className="text-destructive">Failed</span>
  }
  if (part.state === 'output-available' || running) {
    return null
  }
  return <span className="text-muted-foreground">Not run</span>
}

export const AgentToolPart = ({
  isLive,
  part,
}: {
  isLive: boolean
  part: DynamicToolUIPart
}) => {
  const { details, kind, title } = getInput(part)
  const approvalId =
    part.state === 'approval-requested' ? part.approval.id : null
  const isAskedElsewhere = useSubscription(remoteAsks, {
    selector: (asks) => approvalId !== null && asks.has(approvalId),
  })
  const icon = ICONS[kind] ?? Wrench01Icon
  const shownDetails = details && (
    <CodeBlock
      className="max-h-60"
      code={details}
      language="text"
      padding="popup"
      size="xs"
      wrap
    />
  )
  if (part.state === 'approval-requested' && isLive) {
    return (
      <ToolCard>
        <ToolCardHeader
          icon={<HugeiconsIcon icon={icon} strokeWidth={2} />}
          title={<span data-mask>{title}</span>}
          status={
            isAskedElsewhere
              ? 'Waiting for an answer on the computer running it'
              : 'Waiting for you'
          }
          actions={
            !isAskedElsewhere && (
              <AgentApproval approvalId={part.approval.id} kind={kind} />
            )
          }
        />
        {shownDetails}
      </ToolCard>
    )
  }
  const running =
    isLive &&
    (part.state === 'input-streaming' ||
      part.state === 'input-available' ||
      part.state === 'approval-responded')
  const output = getOutput(part)
  const error = part.state === 'output-error' ? part.errorText : null
  const result =
    kind === PLAN_TOOL && output ? (
      <Response disallowedElements={MODEL_DISALLOWED_ELEMENTS}>
        {output}
      </Response>
    ) : (
      (output ?? error) && (
        <p
          data-mask
          className="text-muted-foreground text-xs whitespace-pre-wrap"
        >
          {output ?? error}
        </p>
      )
    )
  return (
    <ChatDisclosure
      icon={icon}
      label={<span data-mask>{title}</span>}
      live={running}
      status={getStatus(part, running)}
    >
      {(shownDetails || result) && (
        <>
          {shownDetails}
          {result}
        </>
      )}
    </ChatDisclosure>
  )
}
