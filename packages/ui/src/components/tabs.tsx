import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import { cn } from '@tamery/ui/utils/cn'
import type { VariantProps } from 'class-variance-authority'

import { tabsListVariants } from './tabs.utils'

const Tabs = ({
  className,
  orientation = 'horizontal',
  ...props
}: TabsPrimitive.Root.Props) => (
  <TabsPrimitive.Root
    data-slot="tabs"
    data-orientation={orientation}
    className={cn(
      `group/tabs flex data-[orientation=horizontal]:flex-col`,
      className
    )}
    {...props}
  />
)

const TabsList = ({
  className,
  variant = 'default',
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) => (
  <TabsPrimitive.List
    data-slot="tabs-list"
    data-variant={variant}
    className={cn(tabsListVariants({ variant }), className)}
    {...props}
  />
)

const TabsTrigger = ({ className, ...props }: TabsPrimitive.Tab.Props) => (
  <TabsPrimitive.Tab
    data-slot="tabs-trigger"
    className={cn(
      `text-foreground/60 after:bg-foreground hover:text-foreground focus-visible:focus-ring data-active:border-border! data-active:bg-input data-active:text-foreground group-data-[variant=bar]/tabs-list:border-border! group-data-[variant=bar]/tabs-list:hover:bg-background/50 group-data-[variant=bar]/tabs-list:data-active:bg-background group-data-[variant=bar]/tabs-list:font-row relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-lg border border-transparent! px-1.5 py-0.5 text-sm whitespace-nowrap transition-all group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start group-data-[orientation=vertical]/tabs:px-3 group-data-[orientation=vertical]/tabs:py-0.5 group-data-[variant=bar]/tabs-list:h-full group-data-[variant=bar]/tabs-list:cursor-default group-data-[variant=bar]/tabs-list:rounded-none group-data-[variant=bar]/tabs-list:border-t-transparent! group-data-[variant=bar]/tabs-list:border-l-transparent! group-data-[variant=bar]/tabs-list:px-3 group-data-[variant=line]/tabs-list:bg-transparent after:absolute after:opacity-0 after:transition-opacity group-data-[orientation=horizontal]/tabs:after:inset-x-0 group-data-[orientation=horizontal]/tabs:after:-bottom-1.25 group-data-[orientation=horizontal]/tabs:after:h-0.5 group-data-[orientation=vertical]/tabs:after:inset-y-0 group-data-[orientation=vertical]/tabs:after:-right-1 group-data-[orientation=vertical]/tabs:after:w-0.5 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-active:shadow-2xs group-data-[variant=bar]/tabs-list:data-active:border-b-transparent! group-data-[variant=bar]/tabs-list:data-active:shadow-none group-data-[variant=line]/tabs-list:data-active:border-transparent! group-data-[variant=line]/tabs-list:data-active:bg-transparent group-data-[variant=line]/tabs-list:data-active:after:opacity-100 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4`,
      className
    )}
    {...props}
  />
)

const TabsContent = ({ className, ...props }: TabsPrimitive.Panel.Props) => (
  <TabsPrimitive.Panel
    data-slot="tabs-content"
    className={cn('flex-1 text-sm outline-none', className)}
    {...props}
  />
)

export { Tabs, TabsContent, TabsList, TabsTrigger }
