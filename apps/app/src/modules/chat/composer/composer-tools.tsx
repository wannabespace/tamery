import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatAgent } from '@tamery/ai/message'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

import { AgentOrModel } from '../agent/agent-or-model'
import { ApprovalModePicker } from '../approval/approval-mode-picker'

export const isAgentChat = (
  agent: ChatAgent | 'offered' | null
): agent is ChatAgent => !!agent && agent !== 'offered'

export const ComposerTools = ({
  agent,
  onAttach,
}: {
  agent: ChatAgent | 'offered' | null
  onAttach: () => void
}) =>
  isAgentChat(agent) ? (
    <AgentOrModel agent={agent} />
  ) : (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <InputGroupButton
              size="icon-round"
              variant="secondary"
              aria-label="Attach files"
              onClick={onAttach}
            />
          }
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
        </TooltipTrigger>
        <TooltipContent side="top">Attach images or PDFs</TooltipContent>
      </Tooltip>
      <AgentOrModel agent={agent} />
      <ApprovalModePicker />
    </>
  )
