import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cardClass } from '@tamery/ui/components/card.utils'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@tamery/ui/components/collapsible'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  smallItemInsetClassName,
  ItemTitle,
} from '@tamery/ui/components/item'
import { cn } from '@tamery/ui/utils/cn'
import type { ComponentProps, ReactNode } from 'react'

export const SettingsGroup = ({
  action,
  children,
  title,
}: {
  action?: ReactNode
  children: ReactNode
  title?: ReactNode
}) => (
  <section className="flex flex-col gap-2">
    {title && (
      <div
        className={cn(
          smallItemInsetClassName,
          'flex items-center justify-between gap-3'
        )}
      >
        <h2 className="text-muted-foreground text-xs font-medium">{title}</h2>
        {action}
      </div>
    )}
    <div className={cn(cardClass, 'flex flex-col overflow-hidden')}>
      {children}
    </div>
  </section>
)

export const SettingsRow = ({
  children,
  dense,
  description,
  htmlFor,
  icon,
  iconVariant,
  start,
  title,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & {
  children?: ReactNode
  dense?: boolean
  description?: ReactNode
  htmlFor?: string
  icon?: ReactNode
  iconVariant?: 'avatar'
  start?: ReactNode
  title: ReactNode
}) => (
  <Item
    size="sm"
    variant="grouped"
    {...props}
    className={cn(dense && 'py-2')}
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- Item renders the title and description into this label
    render={htmlFor ? <label htmlFor={htmlFor} /> : undefined}
  >
    {start}
    {icon && <ItemMedia variant={iconVariant}>{icon}</ItemMedia>}
    <ItemContent>
      <ItemTitle>{title}</ItemTitle>
      {description && (
        <ItemDescription className="line-clamp-none">
          {description}
        </ItemDescription>
      )}
    </ItemContent>
    {children && <ItemActions>{children}</ItemActions>}
  </Item>
)

export const SettingsDisclosure = ({
  children,
  title,
}: {
  children: ReactNode
  title: ReactNode
}) => (
  <Collapsible>
    <Item
      size="sm"
      variant="grouped"
      render={<CollapsibleTrigger variant="disclosure" className="h-auto" />}
    >
      <ItemMedia>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          strokeWidth={2}
          className="size-4 transition-transform duration-100 group-data-panel-open/item:rotate-180"
        />
      </ItemMedia>
      {title}
    </Item>
    <CollapsibleContent className="ease-house h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0">
      {children}
    </CollapsibleContent>
  </Collapsible>
)
