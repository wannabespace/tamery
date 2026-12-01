import { MoreHorizontalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '@tamery/ui/components/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { cn } from '@tamery/ui/lib/utils'
import type { HTMLAttributes, MouseEvent, ReactElement } from 'react'
import { cloneElement, useState } from 'react'

import type { AppContextMenuProps } from '~/components/app-menu'
import {
  isNativeAvailable,
  popupNativeMenu,
  toNativeMenu,
} from '~/components/app-menu-native'
import {
  contextMenuParts,
  dropdownMenuParts,
  renderWebNodes,
} from '~/components/app-menu-web'

export const openContextMenuOn = (element: Element) => {
  const { bottom, left } = element.getBoundingClientRect()
  element.dispatchEvent(
    new globalThis.MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: left,
      clientY: bottom,
    })
  )
}

const resolveItems = (items: AppContextMenuProps['items']) =>
  typeof items === 'function' ? items() : items

const isEmptyMenu = (items: AppContextMenuProps['items']) =>
  Array.isArray(items) && items.length === 0

const WebMenuItems = ({
  items,
  parts,
}: Pick<AppContextMenuProps, 'items'> & { parts: typeof contextMenuParts }) =>
  renderWebNodes(resolveItems(items), parts)

export const AppContextMenu = ({
  items,
  children,
  open,
  onOpenChange,
  render,
  className,
  style,
  contentProps,
}: AppContextMenuProps) => {
  const [isNativeOpen, setIsNativeOpen] = useState(false)

  if (isEmptyMenu(items)) {
    if (render) {
      // oxlint-disable-next-line react/no-clone-element -- the row keeps its caller's element with no menu trigger props
      return cloneElement(render, undefined, children)
    }
    return (
      <div className={cn('select-none', className)} style={style}>
        {children}
      </div>
    )
  }

  if (!isNativeAvailable()) {
    return (
      <ContextMenu
        open={open}
        onOpenChange={(next, details) => {
          if (next && resolveItems(items).length === 0) {
            details.cancel()
            return
          }
          onOpenChange?.(next)
        }}
      >
        <ContextMenuTrigger className={className} style={style} render={render}>
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent {...contentProps}>
          <WebMenuItems items={items} parts={contextMenuParts} />
        </ContextMenuContent>
      </ContextMenu>
    )
  }

  const handleContextMenu = async (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    if (isNativeOpen) {
      return
    }

    const resolved = resolveItems(items)
    if (resolved.length === 0) {
      return
    }
    const { nativeItems, handlers } = toNativeMenu(resolved)

    setIsNativeOpen(true)
    onOpenChange?.(true)

    await popupNativeMenu({
      handlers,
      nativeItems,
      onClose: () => {
        setIsNativeOpen(false)
        onOpenChange?.(false)
      },
    })
  }

  const triggerProps = {
    'data-popup-open': isNativeOpen ? '' : undefined,
    onContextMenu: handleContextMenu,
  }

  if (render) {
    // oxlint-disable-next-line react/no-clone-element
    return cloneElement(render, triggerProps, children)
  }

  return (
    <div
      className={cn('select-none', className)}
      style={style}
      {...triggerProps}
    >
      {children}
    </div>
  )
}

const stopPropagation = (e: MouseEvent) => e.stopPropagation()

const defaultMenuButton = <Button variant="ghost" size="icon-xs" />

export const AppMenuButton = ({
  items,
  className,
  contentProps,
  render = defaultMenuButton,
  variant = 'default',
}: Pick<AppContextMenuProps, 'items' | 'className' | 'contentProps'> & {
  render?: ReactElement<HTMLAttributes<HTMLElement>>
  variant?: 'default' | 'muted'
}) => {
  const [isNativeOpen, setIsNativeOpen] = useState(false)
  const icon = <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />

  if (isEmptyMenu(items)) {
    // oxlint-disable-next-line react/no-clone-element -- an empty menu holds the trigger's space with no trigger
    return cloneElement(
      render,
      {
        'aria-hidden': true,
        className: cn('invisible', render.props.className, className),
        tabIndex: -1,
      },
      icon
    )
  }

  // oxlint-disable-next-line react/no-clone-element
  const trigger = cloneElement(render, {
    'aria-label': 'More actions',
    className: cn(
      variant === 'muted' && 'text-muted-foreground',
      render.props.className,
      className
    ),
    onClick: stopPropagation,
    onMouseDown: stopPropagation,
  })

  if (!isNativeAvailable()) {
    return (
      <DropdownMenu
        onOpenChange={(next, details) => {
          if (next && resolveItems(items).length === 0) {
            details.cancel()
          }
        }}
      >
        <DropdownMenuTrigger render={trigger}>{icon}</DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onClick={stopPropagation}
          onContextMenu={stopPropagation}
          {...contentProps}
        >
          <WebMenuItems items={items} parts={dropdownMenuParts} />
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  const handleClick = async (e: MouseEvent<HTMLElement>) => {
    e.stopPropagation()

    if (isNativeOpen) {
      return
    }

    const resolved = resolveItems(items)
    if (resolved.length === 0) {
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const { nativeItems, handlers } = toNativeMenu(resolved)

    setIsNativeOpen(true)

    await popupNativeMenu({
      handlers,
      nativeItems,
      onClose: () => setIsNativeOpen(false),
      position: { x: rect.left, y: rect.bottom + 4 },
    })
  }

  // oxlint-disable-next-line react/no-clone-element
  return cloneElement(
    trigger,
    {
      'aria-expanded': isNativeOpen,
      'aria-haspopup': 'menu',
      onClick: handleClick,
    },
    icon
  )
}
