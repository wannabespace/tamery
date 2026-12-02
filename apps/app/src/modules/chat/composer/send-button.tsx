import { ArrowUp02Icon, StopIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'

const getSendLabel = ({
  isSql,
  isWorking,
  sendsNow,
  showStop,
}: {
  isSql: boolean
  isWorking: boolean
  sendsNow: boolean
  showStop: boolean
}) => {
  if (showStop) {
    return 'Stop generating'
  }
  if (sendsNow) {
    return 'Send now'
  }
  if (isWorking) {
    return 'Queue message'
  }
  return isSql ? 'Run SQL' : 'Send message'
}

export const SendButton = ({
  canSend,
  isSql,
  isWorking,
  onSend,
  onStop,
  sendsNow,
}: {
  canSend: boolean
  isSql: boolean
  isWorking: boolean
  onSend: () => void
  onStop: () => void
  sendsNow: boolean
}) => {
  const showStop = isWorking && !canSend
  const label = getSendLabel({ isSql, isWorking, sendsNow, showStop })
  return (
    <>
      {isWorking && canSend && (
        <Tooltip>
          <TooltipTrigger
            render={
              <InputGroupButton
                size="icon-round"
                variant="ghost-muted"
                aria-label="Stop generating"
                onClick={onStop}
              />
            }
          >
            <HugeiconsIcon icon={StopIcon} strokeWidth={2} />
          </TooltipTrigger>
          <TooltipContent side="top">Stop generating</TooltipContent>
        </Tooltip>
      )}
      <Tooltip
        shortcut={
          canSend && (
            <ShortcutKbd shortcut={sendsNow ? 'chatSendNow' : 'chatSend'} />
          )
        }
      >
        <TooltipTrigger
          render={
            <InputGroupButton
              size="icon-round"
              variant="default"
              aria-label={label}
              {...(showStop
                ? { onClick: onStop }
                : {
                    disabled: !canSend,
                    onClick: (event) => {
                      event.preventDefault()
                      onSend()
                    },
                  })}
            />
          }
        >
          <HugeiconsIcon
            icon={showStop ? StopIcon : ArrowUp02Icon}
            strokeWidth={2}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{label}</TooltipContent>
      </Tooltip>
    </>
  )
}
