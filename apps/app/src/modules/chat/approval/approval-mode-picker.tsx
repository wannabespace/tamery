import { FlashIcon, SecurityCheckIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import { cn } from '@tamery/ui/utils/cn'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'

import type { ApprovalMode } from '../stores'
import { approvalModeValue, setApprovalMode, syncApprovalMode } from '../stores'

const APPROVAL_MODES = {
  ask: {
    description: 'Every change and command waits for your Run',
    icon: SecurityCheckIcon,
    label: 'Ask',
  },
  auto: {
    description: 'Safe ones run on their own, risky ones wait for you',
    icon: FlashIcon,
    label: 'Auto',
  },
} satisfies Record<ApprovalMode, unknown>

export const ApprovalModePicker = () => {
  const mode = useSubscription(approvalModeValue)
  const { icon, label } = APPROVAL_MODES[mode]

  useEffect(() => {
    void syncApprovalMode()
  }, [])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            variant="ghost-muted"
            aria-label={`Approvals: ${label}`}
            className="shrink-0"
          />
        }
      >
        <HugeiconsIcon
          icon={icon}
          strokeWidth={2}
          className={cn(mode === 'auto' && 'text-primary')}
        />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-64">
        <DropdownMenuRadioGroup
          value={mode}
          onValueChange={async (next: ApprovalMode) => {
            posthog.capture('ai_chat_approval_mode_changed', {
              mode: await setApprovalMode(next),
            })
          }}
        >
          <DropdownMenuLabel>Changes and commands</DropdownMenuLabel>
          {Object.entries(APPROVAL_MODES).map(([value, option]) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              <HugeiconsIcon icon={option.icon} strokeWidth={2} />
              <span className="flex flex-col">
                {option.label}
                <span className="text-muted-foreground text-xs">
                  {option.description}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
