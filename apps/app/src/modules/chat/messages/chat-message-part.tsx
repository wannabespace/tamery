import { BrainIcon } from '@hugeicons/core-free-icons'
import type { AppMessagePart } from '@tamery/ai/message'
import { MCP_TOOL_PREFIX } from '@tamery/shared/mcp-servers'
import { Response } from '@tamery/ui/components/response'
import { isStaticToolUIPart } from 'ai'

import { AgentToolPart } from '../tools/agent-tool-part'
import { ToolPart } from '../tools/chat-tool-part'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { McpToolPart } from '../tools/mcp-tool-part'
import { ChatDisclosure } from './chat-disclosure'
import { MODEL_DISALLOWED_ELEMENTS } from './model-elements'
import { useResponseSlots } from './response-slots'

export const MessagePart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: AppMessagePart
}) => {
  const slots = useResponseSlots()
  if (isStaticToolUIPart(part)) {
    return <ToolPart actions={actions} part={part} />
  }

  switch (part.type) {
    case 'dynamic-tool': {
      return !part.providerExecuted &&
        part.toolName.startsWith(MCP_TOOL_PREFIX) ? (
        <McpToolPart actions={actions} part={part} />
      ) : (
        <AgentToolPart isLive={actions.isLive} part={part} />
      )
    }
    case 'text': {
      return part.text.trim() ? (
        <Response {...slots} disallowedElements={MODEL_DISALLOWED_ELEMENTS}>
          {part.text}
        </Response>
      ) : null
    }
    case 'reasoning': {
      return part.text.trim() ? (
        <ChatDisclosure icon={BrainIcon} label="Thinking">
          <div className="text-muted-foreground">
            <Response disallowedElements={MODEL_DISALLOWED_ELEMENTS}>
              {part.text}
            </Response>
          </div>
        </ChatDisclosure>
      ) : null
    }
    default: {
      return null
    }
  }
}
