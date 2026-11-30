import { AiNetworkIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatAgent } from '@tamery/ai/message'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

import { ModelPicker } from '../model/model-picker'

export const AgentOrModel = ({
  agent,
}: {
  agent: ChatAgent | 'offered' | null
}) =>
  !agent || agent === 'offered' ? (
    <ModelPicker offersAgents={agent === 'offered'} />
  ) : (
    <Tooltip>
      <TooltipTrigger
        render={
          <InputGroupButton
            variant="ghost-muted"
            className="min-w-0"
            disabled
            focusableWhenDisabled
          />
        }
      >
        <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />
        <span data-mask className="text-foreground truncate">
          {agent.name}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">
        This chat runs on your agent. Start a new chat to use a model.
      </TooltipContent>
    </Tooltip>
  )
