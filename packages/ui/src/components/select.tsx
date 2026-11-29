import { Select as SelectPrimitive } from '@base-ui/react/select'
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useFieldInvalidMark } from '@tamery/ui/components/field'
import { cn } from '@tamery/ui/lib/utils'
import type { VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { selectTriggerVariants } from './select.utils'

type SelectSize = 'xs' | 'sm' | 'default'

const Select = SelectPrimitive.Root

const SelectGroup = ({ className, ...props }: SelectPrimitive.Group.Props) => (
  <SelectPrimitive.Group
    data-slot="select-group"
    className={cn('scroll-my-1.5 p-1', className)}
    {...props}
  />
)

const SelectValue = ({ className, ...props }: SelectPrimitive.Value.Props) => (
  <SelectPrimitive.Value
    data-slot="select-value"
    className={cn('flex flex-1 text-left', className)}
    {...props}
  />
)

const SelectTrigger = ({
  className,
  size = 'default',
  variant = 'outline',
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: SelectSize
} & VariantProps<typeof selectTriggerVariants>) => {
  const invalidMark = useFieldInvalidMark()

  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      aria-invalid={invalidMark ? true : undefined}
      // oxlint-disable-next-line tamery/no-comments
      // A div, not a button: the invalid mark inside is a button of its own.
      nativeButton={false}
      render={<div />}
      className={cn(selectTriggerVariants({ className, variant }))}
      {...props}
    >
      {children}
      {invalidMark && <span className="ml-auto flex">{invalidMark}</span>}
      <SelectPrimitive.Icon
        render={
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            className="text-muted-foreground pointer-events-none size-4"
          />
        }
      />
    </SelectPrimitive.Trigger>
  )
}

const SelectScrollUpButton = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) => (
  <SelectPrimitive.ScrollUpArrow
    data-slot="select-scroll-up-button"
    className={cn(
      `bg-popover top-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4`,
      className
    )}
    {...props}
  >
    <HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
  </SelectPrimitive.ScrollUpArrow>
)

const SelectScrollDownButton = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) => (
  <SelectPrimitive.ScrollDownArrow
    data-slot="select-scroll-down-button"
    className={cn(
      `bg-popover bottom-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4`,
      className
    )}
    {...props}
  >
    <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
  </SelectPrimitive.ScrollDownArrow>
)

const SelectContent = ({
  className,
  children,
  side = 'bottom',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  alignItemWithTrigger = true,
  size = 'default',
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset' | 'alignItemWithTrigger'
  > & { size?: SelectSize }) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Positioner
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      alignItemWithTrigger={alignItemWithTrigger}
      className="isolate z-50"
    >
      <SelectPrimitive.Popup
        data-slot="select-content"
        data-align-trigger={alignItemWithTrigger}
        data-size={size}
        className={cn(
          `bg-popover text-popover-foreground ring-foreground/4 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 relative isolate z-50 max-h-(--available-height) min-w-(--anchor-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl shadow-xl ring ease-[cubic-bezier(0.32,0.72,0,1)] data-closed:duration-100 data-open:duration-150 data-[align-trigger=true]:animate-none data-[size=sm]:rounded-lg data-[size=xs]:rounded-md`,
          className
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.List className="p-1">{children}</SelectPrimitive.List>
        <SelectScrollDownButton />
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>
)

const SelectLabel = ({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) => (
  <SelectPrimitive.GroupLabel
    data-slot="select-label"
    className={cn('text-muted-foreground px-2 py-1 text-xs', className)}
    {...props}
  />
)

const SelectItem = ({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) => (
  <SelectPrimitive.Item
    data-slot="select-item"
    className={cn(
      `focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground relative flex min-h-7 w-full cursor-default items-center gap-2 rounded-lg py-1.5 pr-8 pl-2 text-sm outline-hidden select-none in-data-[size=sm]:rounded-md in-data-[size=xs]:min-h-6 in-data-[size=xs]:gap-1.5 in-data-[size=xs]:rounded-sm in-data-[size=xs]:py-1 in-data-[size=xs]:pr-7 in-data-[size=xs]:text-xs data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 in-data-[size=xs]:[&_svg:not([class*='size-'])]:size-3 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2`,
      className
    )}
    {...props}
  >
    {/* oxlint-disable-next-line tamery/no-comments */}
    {/* Sync with the trigger's `select-value` layout: the open popup lays this text over it. */}
    <SelectPrimitive.ItemText className="flex min-w-0 flex-1 items-center gap-2 truncate in-data-[size=xs]:gap-1.5">
      {children}
    </SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator
      render={
        <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
      }
    >
      <HugeiconsIcon
        icon={Tick02Icon}
        strokeWidth={2}
        className="pointer-events-none"
      />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
)

const SelectSeparator = ({
  className,
  ...props
}: SelectPrimitive.Separator.Props) => (
  <SelectPrimitive.Separator
    data-slot="select-separator"
    className={cn('bg-border pointer-events-none -mx-1.5 my-1 h-px', className)}
    {...props}
  />
)

const SelectEmpty = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    data-slot="select-empty"
    className={cn(
      'text-muted-foreground w-full py-6 text-center text-sm',
      className
    )}
    {...props}
  />
)

export {
  Select,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
