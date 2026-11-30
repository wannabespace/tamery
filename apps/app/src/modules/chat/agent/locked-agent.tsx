import { AiNetworkIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

export const LockedAgent = ({ name }: { name: string }) => (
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
        {name}
      </span>
    </TooltipTrigger>
    <TooltipContent side="top">
      This chat runs on your agent. Start a new chat to use a model.
    </TooltipContent>
  </Tooltip>
)
