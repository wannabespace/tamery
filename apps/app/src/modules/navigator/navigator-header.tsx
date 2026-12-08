import {
  FolderAddIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  Search01Icon,
  ArrowDown01Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { uppercaseFirst } from '@tamery/shared/utils'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@tamery/ui/components/sidebar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useParams } from '@tanstack/react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useDeferredValue, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { getCapabilities } from '~/core/catalog/capabilities'
import { useObjectNames } from '~/core/catalog/names'
import { useConnectionContext } from '~/core/connection/route'
import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'
import { startNewChat, useIsBlankChatOpen } from '~/modules/chat/open-chat'

import { createSchemaDialogRef } from './create-schema-dialog'
import { createTableDialogRef } from './create-table-dialog'
import {
  focusSearchAfter,
  navigatorSearchInput,
  revealNavigatorSearch,
} from './keyboard'
import type { NavigatorMode } from './stores'
import {
  createViewDialogRef,
  getNavigatorStore,
  navigatorOpenValue,
} from './stores'
import { TablesRefresh } from './tables-refresh'

const ROLL = {
  center: { opacity: 1, transform: 'translateY(0%)' },
  enter: (direction: number) => ({
    opacity: 0,
    transform: `translateY(${direction * 100}%)`,
  }),
  exit: (direction: number) => ({
    opacity: 0,
    transform: `translateY(${direction * -100}%)`,
  }),
}

export const showNavigatorSection = (
  resourceId: string,
  section: NavigatorMode
) => {
  focusSearchAfter(() => {
    navigatorOpenValue.set(true)
    getNavigatorStore(resourceId).set(section)
  })
  posthog.capture('navigator_switched', { to: section })
}

export const NavigatorHeader = () => {
  const { connectionResource, dialect } = useConnectionContext()
  const { tabId } = useParams({ strict: false })
  const navigator = useSubscription(
    getNavigatorStore(connectionResource.id, tabId)
  )
  const names = useObjectNames()
  const sections = [
    {
      description: 'Browse and open your data',
      label: `${uppercaseFirst(names.table)}s`,
      shortcut: 'navigatorTables',
      value: 'tables',
    },
    {
      description: 'Indexes, constraints and the rest',
      label: 'Schema',
      shortcut: 'navigatorSchema',
      value: 'definitions',
    },
    {
      description: 'Ask AI about this database',
      label: 'Chats',
      shortcut: 'navigatorChats',
      value: 'chats',
    },
  ] as const
  const active =
    sections.find(({ value }) => value === navigator) ?? sections[0]
  // WARN(engine): Deferred: Motion dates an animation from the start of the switch's long synchronous render, so a roll in that render never shows.
  const titledSection = useDeferredValue(navigator)
  const titled =
    sections.find(({ value }) => value === titledSection) ?? sections[0]
  const activeIndex = sections.indexOf(titled)
  const [roll, setRoll] = useState({ direction: 1, index: activeIndex })
  if (activeIndex !== roll.index) {
    setRoll({
      direction: Math.sign(activeIndex - roll.index),
      index: activeIndex,
    })
  }
  const reduceMotion = useReducedMotion()
  const isBlankChatOpen = useIsBlankChatOpen(connectionResource.id, tabId)
  const newTable = {
    icon: PlusSignIcon,
    label: `New ${names.table}`,
    create: () => createTableDialogRef.current?.create(),
  }
  const createActions = [
    newTable,
    ...(isSqlDialect(dialect)
      ? [
          {
            icon: ViewIcon,
            label: 'New view',
            create: () => createViewDialogRef.current?.create(),
          },
        ]
      : []),
    ...(getCapabilities(dialect).flags.includes('schemas')
      ? [
          {
            icon: FolderAddIcon,
            label: 'New schema',
            create: () => createSchemaDialogRef.current?.create(),
          },
        ]
      : []),
  ]

  return (
    <div className="mb-1 shrink-0">
      <div className="relative h-8 [clip-path:inset(-3px)] group-has-[[data-active]_[data-search-open]]/navigator:invisible">
        <AnimatePresence
          initial={false}
          mode="popLayout"
          custom={roll.direction}
        >
          <motion.div
            key={titled.value}
            className="flex h-8 items-center pl-2"
            custom={roll.direction}
            variants={ROLL}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              duration: reduceMotion ? 0 : 0.18,
              ease: [0.32, 0.72, 0, 1],
            }}
          >
            <DropdownMenu>
              <Tooltip
                shortcut={sections.map(({ shortcut }) => (
                  <ShortcutKbd key={shortcut} shortcut={shortcut} />
                ))}
              >
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger
                      render={<Button variant="heading" size="sm" />}
                    />
                  }
                >
                  {titled.label}
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    strokeWidth={2}
                    data-icon="inline-end"
                    className="text-muted-foreground size-4 transition-transform group-aria-expanded/button:rotate-180"
                  />
                </TooltipTrigger>
                <TooltipContent side="bottom">Switch section</TooltipContent>
              </Tooltip>
              {/* WARN(engine): A pick rolls this row and its trigger away; base-ui would return focus there and drop it to body. */}
              <DropdownMenuContent
                className="min-w-48"
                finalFocus={() =>
                  getNavigatorStore(connectionResource.id).get() ===
                    titled.value || navigatorSearchInput()
                }
              >
                {sections.map(({ description, label, shortcut, value }) => (
                  <DropdownMenuItem
                    key={value}
                    onClick={() =>
                      showNavigatorSection(connectionResource.id, value)
                    }
                  >
                    <span className="flex flex-col">
                      {label}
                      <span className="text-muted-foreground text-xs">
                        {description}
                      </span>
                    </span>
                    <DropdownMenuShortcut>
                      <ShortcutKbd shortcut={shortcut} />
                    </DropdownMenuShortcut>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="ml-auto flex items-center">
              {titled.value === 'tables' &&
                (createActions.length === 1 ? (
                  <IconButton
                    variant="ghost-muted"
                    size="icon-sm"
                    icon={PlusSignIcon}
                    label={newTable.label}
                    side="bottom"
                    onClick={() => newTable.create()}
                  />
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost-muted"
                          size="icon-sm"
                          aria-label="New"
                        />
                      }
                    >
                      <HugeiconsIcon
                        icon={PlusSignIcon}
                        strokeWidth={2}
                        className="size-4"
                      />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {createActions.map((action) => (
                        <DropdownMenuItem
                          key={action.label}
                          onClick={() => action.create()}
                        >
                          <HugeiconsIcon icon={action.icon} strokeWidth={2} />
                          {action.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ))}
              {titled.value === 'tables' && <TablesRefresh />}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost-muted"
                      size="icon-sm"
                      aria-label={`Search ${titled.label.toLowerCase()}`}
                      onClick={revealNavigatorSearch}
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={Search01Icon}
                    strokeWidth={2}
                    className="size-4"
                  />
                </TooltipTrigger>
                <TooltipContent side="bottom">Search</TooltipContent>
              </Tooltip>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      {active.value === 'chats' && (
        <SidebarMenu className="mt-2 mb-2 pl-2 group-has-[[data-active]_[data-search-open]_input:not(:placeholder-shown)]/navigator:hidden">
          <SidebarMenuItem>
            <Tooltip shortcut={<ShortcutKbd shortcut="aiChat" />}>
              <TooltipTrigger
                render={
                  <SidebarMenuButton
                    isActive={isBlankChatOpen}
                    onClick={() => startNewChat(connectionResource.id)}
                  />
                }
              >
                <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} />
                <span>New chat</span>
              </TooltipTrigger>
              <TooltipContent side="right" />
            </Tooltip>
          </SidebarMenuItem>
        </SidebarMenu>
      )}
    </div>
  )
}
