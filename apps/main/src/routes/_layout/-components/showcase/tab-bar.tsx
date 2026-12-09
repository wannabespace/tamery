import {
  AiChat02Icon,
  HierarchyIcon,
  HistoryIcon,
  LayoutTable02Icon,
  PlusSignIcon,
  Refresh01Icon,
  SidebarLeftIcon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import { Separator } from '@tamery/ui/components/separator'
import { cn } from '@tamery/ui/utils/cn'

import type { ShowcaseTab } from './playback'

export const TabBar = ({
  chatTitle,
  onPick,
  tab,
}: {
  chatTitle: string
  onPick: (tab: ShowcaseTab) => void
  tab: ShowcaseTab
}) => {
  const tabs: { icon: IconSvgElement; id?: ShowcaseTab; name: string }[] = [
    { icon: LayoutTable02Icon, name: 'users' },
    { icon: LayoutTable02Icon, id: 'table', name: 'orders' },
    { icon: HierarchyIcon, id: 'schema', name: 'Visualizer' },
    { icon: AiChat02Icon, id: 'chat', name: chatTitle },
  ]

  return (
    <div className="bg-body/50 flex h-8 shrink-0 items-stretch">
      <div
        inert
        className="flex shrink-0 items-center gap-0.5 border-r border-b px-1"
      >
        <Button variant="ghost-muted" size="icon-xs">
          <HugeiconsIcon icon={SidebarLeftIcon} strokeWidth={2} />
        </Button>
        <Separator orientation="vertical" className="mx-0.5 h-4!" />
        <Button variant="ghost-muted" size="icon-xs">
          <HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="flex min-w-0 flex-1 items-stretch overflow-hidden">
        {tabs.map(({ icon, id, name }) => (
          <button
            key={id ?? name}
            type="button"
            inert={!id}
            aria-pressed={id === tab}
            onClick={() => id && onPick(id)}
            className={cn(
              'text-muted-foreground font-row hover:text-foreground flex h-full shrink-0 items-center gap-1.5 border-r border-b px-3 text-sm whitespace-nowrap transition-colors duration-200',
              id === tab && 'bg-background text-foreground border-b-transparent'
            )}
          >
            <HugeiconsIcon
              icon={icon}
              strokeWidth={2}
              className={cn(
                'size-3.5 shrink-0 transition-colors duration-200',
                id === tab ? 'text-primary' : 'text-muted-foreground/60'
              )}
            />
            {name}
          </button>
        ))}
        <div className="flex-1 border-b" />
      </div>
      <div
        inert
        className="flex shrink-0 items-center gap-0.5 border-b border-l px-1"
      >
        <Button variant="ghost-muted" size="icon-xs">
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
        </Button>
        <Separator orientation="vertical" className="mx-0.5 h-4!" />
        <Button variant="ghost-muted" size="icon-xs">
          <HugeiconsIcon icon={HistoryIcon} strokeWidth={2} />
        </Button>
      </div>
    </div>
  )
}
