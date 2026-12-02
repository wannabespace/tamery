import { PlugSocketIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { McpToolResult } from '@tamery/shared/mcp-servers'
import { MCP_TOOL_PREFIX } from '@tamery/shared/mcp-servers'
import { Button } from '@tamery/ui/components/button'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { useMutation } from '@tanstack/react-query'
import type { DynamicToolUIPart } from 'ai'
import { useSubscription } from 'seitu/react'

import { useMcpTool } from '~/core/user/mcp-servers'

import { ChatDisclosure } from '../messages/chat-disclosure'
import type { ToolPartActions } from './chat-tool-types'
import { runningMcpCallsStore } from './mcp-tool-runs'
import { decidedElsewhereStore } from './tool-call-claim'
import { ToolCard, ToolCardHeader } from './tool-card'

/** WARN(security): The output came from another app's server; read its fields defensively. */
const getOutput = (part: DynamicToolUIPart): McpToolResult | null => {
  const output: unknown = part.state === 'output-available' ? part.output : null
  return output &&
    typeof output === 'object' &&
    'text' in output &&
    typeof output.text === 'string'
    ? {
        isError: 'isError' in output && output.isError === true,
        text: output.text,
      }
    : null
}

const getStatus = (
  part: DynamicToolUIPart,
  output: McpToolResult | null,
  isDecidedElsewhere: boolean
) => {
  if (part.state === 'input-available' && isDecidedElsewhere) {
    return (
      <span className="text-muted-foreground">Decided in another window</span>
    )
  }
  if (part.state === 'output-error' || output?.isError) {
    return <span className="text-destructive">Failed</span>
  }
  return part.state === 'output-available' ? null : (
    <span className="text-muted-foreground">Not run</span>
  )
}

export const McpToolPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: DynamicToolUIPart
}) => {
  const found = useMcpTool(part.toolName)
  const isRunning = useSubscription(runningMcpCallsStore, {
    selector: (calls) => !!calls[part.toolCallId],
  })
  const isDecidedElsewhere = useSubscription(decidedElsewhereStore, {
    selector: (calls) => !!calls[part.toolCallId],
  })
  const decide = useMutation({
    mutationFn: (approved: boolean) =>
      actions.decide?.mcp({
        approved,
        call: {
          input: part.input,
          toolCallId: part.toolCallId,
          toolName: part.toolName,
        },
      }) ?? Promise.resolve(),
  })
  const title = found
    ? `${found.server.name}: ${found.tool.title}`
    : part.toolName.slice(MCP_TOOL_PREFIX.length).replace('__', ': ')
  const input = JSON.stringify(part.input ?? {}, null, 2)
  const icon = <HugeiconsIcon icon={PlugSocketIcon} strokeWidth={2} />

  if (
    part.state === 'input-available' &&
    !isRunning &&
    !isDecidedElsewhere &&
    actions.decide
  ) {
    return (
      <ToolCard>
        <ToolCardHeader
          icon={icon}
          title={<span data-mask>{title}</span>}
          status={
            found
              ? 'Waiting for you'
              : 'Only in the desktop app where it was added'
          }
          actions={
            <>
              <Button
                autoFocus
                size="xs"
                variant="ghost-muted"
                disabled={decide.isPending}
                onClick={() => decide.mutate(false)}
              >
                Decline
              </Button>
              {found && (
                <Button
                  size="xs"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate(true)}
                >
                  Run
                </Button>
              )}
            </>
          }
        />
        <CodeBlock
          className="max-h-60"
          code={input}
          language="json"
          padding="popup"
          size="xs"
          wrap
        />
      </ToolCard>
    )
  }

  const output = getOutput(part)
  const running =
    isRunning ||
    (actions.isLive &&
      !isDecidedElsewhere &&
      (part.state === 'input-streaming' || part.state === 'input-available'))
  const text =
    output?.text ?? (part.state === 'output-error' ? part.errorText : null)
  return (
    <ChatDisclosure
      icon={PlugSocketIcon}
      label={<span data-mask>{title}</span>}
      live={running}
      status={running ? null : getStatus(part, output, isDecidedElsewhere)}
    >
      <div data-mask className="flex flex-col gap-1.5">
        <CodeBlock
          className="max-h-40"
          code={input}
          language="json"
          padding="popup"
          size="xs"
          wrap
        />
        {text && (
          <p className="text-muted-foreground max-h-60 overflow-auto text-xs whitespace-pre-wrap">
            {text}
          </p>
        )}
      </div>
    </ChatDisclosure>
  )
}
