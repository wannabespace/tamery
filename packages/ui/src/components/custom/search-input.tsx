import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useHotkey } from '@tanstack/react-hotkeys'
import type * as React from 'react'
import { useRef } from 'react'

import { Button } from '../button'

export const SearchInput = ({
  className,
  end,
  size,
  start,
  value,
  onClear,
  ...props
}: Omit<React.ComponentProps<'input'>, 'size'> &
  Pick<React.ComponentProps<typeof InputGroup>, 'size'> & {
    end?: React.ReactNode
    onClear: () => void
    start?: React.ReactNode
  }) => {
  const groupRef = useRef<HTMLDivElement>(null)
  const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value)
  useHotkey('Escape', onClear, { enabled: hasValue, target: groupRef })

  return (
    <InputGroup ref={groupRef} className={className} size={size}>
      <InputGroupInput value={value} {...props} />
      {start && <InputGroupAddon>{start}</InputGroupAddon>}
      {(hasValue || end) && (
        <InputGroupAddon align="inline-end">
          {end}
          {hasValue && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Clear"
                    className="text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    onClick={(event) => {
                      onClear()
                      event.currentTarget
                        .closest('[data-slot=input-group]')
                        ?.querySelector('input')
                        ?.focus()
                    }}
                  />
                }
              >
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
              </TooltipTrigger>
              <TooltipContent side="top">Clear</TooltipContent>
            </Tooltip>
          )}
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}
