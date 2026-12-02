import {
  ArrowDown02Icon,
  ArrowUp02Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  PencilEdit01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { isAiKeyProvider } from '@tamery/shared/ai-provider'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/lib/utils'
import { useMutation } from '@tanstack/react-query'
import { Reorder, useDragControls } from 'motion/react'
import { useState } from 'react'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import type { AiProvider } from '~/core/user/ai-providers'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'
import { agentsQuery } from '~/modules/chat/agent/agents'
import { chatProviderPinsValue } from '~/modules/chat/stores'
import { REORDER_TRANSITION } from '~/utils/reorder'

import type { KeyKind } from './ai-key-form'
import {
  getProviderDescription,
  getProviderName,
} from './ai-provider-description'
import { ProviderIcon } from './ai-provider-icon'
import { AI_PROVIDERS_SCOPE, refreshAi } from './refresh-ai'

export const ProviderRow = ({
  isFirst,
  isLast,
  isLocal,
  isOnly,
  onDragEnd,
  onMove,
  onReplace,
  provider,
}: {
  isFirst: boolean
  isLast: boolean
  isLocal: boolean
  isOnly: boolean
  onDragEnd: () => void
  onMove: (delta: number) => void
  onReplace: (kind: KeyKind) => void
  provider: AiProvider
}) => {
  const name = getProviderName(provider)
  const isAlone = isFirst && isLast
  let label = 'Drag or press ↑ ↓ to reorder'
  if (isAlone) {
    label = isOnly
      ? 'Nothing to reorder'
      : 'Coding agents stay above other providers'
  }
  const dragControls = useDragControls()
  const [isDragging, setIsDragging] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const event = { properties: { kind: provider.kind } }
  const remove = useMutation({
    ...orpc.account.aiProviders.remove.mutationOptions(),
    meta: { event: 'ai_provider_removed', ...event },
    scope: AI_PROVIDERS_SCOPE,
    onSuccess: async () => {
      chatProviderPinsValue.set((pins) =>
        Object.fromEntries(
          Object.entries(pins).filter(([, id]) => id !== provider.id)
        )
      )
      if (provider.agentId && isLocal) {
        queryClient.setQueryData(
          agentsQuery.queryKey,
          await window.electron?.acp.remove(provider.agentId)
        )
      }
      await refreshAi()
    },
  })
  const toggle = useMutation({
    ...orpc.account.aiProviders.setEnabled.mutationOptions(),
    meta: { event: 'ai_provider_toggled', ...event },
    scope: AI_PROVIDERS_SCOPE,
    onSuccess: refreshAi,
  })
  const { kind } = provider
  const items: AppMenuNode[] = [
    ...(isFirst
      ? []
      : [
          { icon: ArrowUp02Icon, label: 'Move up', onSelect: () => onMove(-1) },
        ]),
    ...(isLast
      ? []
      : [
          {
            icon: ArrowDown02Icon,
            label: 'Move down',
            onSelect: () => onMove(1),
          },
        ]),
    ...(isAiKeyProvider(kind) || kind === 'endpoint'
      ? [
          {
            icon: PencilEdit01Icon,
            label: 'Replace key',
            onSelect: () => onReplace(kind),
          },
        ]
      : []),
    ...(provider.kind === 'tamery'
      ? []
      : [
          { type: 'separator' as const },
          {
            icon: Delete02Icon,
            label: 'Remove…',
            onSelect: () => setIsConfirming(true),
            variant: 'destructive' as const,
          },
        ]),
  ]

  // WARN(engine): The wrapper makes every row its own last child, so `Reorder.Item` carries the grouped border (`border-b last:border-b-0`).
  return (
    <Reorder.Item
      as="div"
      value={provider.id}
      drag="y"
      dragControls={dragControls}
      dragListener={false}
      layout="position"
      transition={{ layout: isDragging ? REORDER_TRANSITION : { duration: 0 } }}
      className={cn(
        'border-foreground/6 relative border-b last:border-b-0',
        isDragging &&
          'bg-card z-10 cursor-grabbing shadow-lg **:cursor-grabbing',
        remove.isPending && 'pointer-events-none opacity-50'
      )}
      onDragStart={() => setIsDragging(true)}
      onDragEnd={() => {
        setIsDragging(false)
        onDragEnd()
      }}
    >
      <AppContextMenu
        items={items}
        render={
          <SettingsRow
            start={
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      aria-disabled={isAlone}
                      aria-label={label}
                      className="text-muted-foreground aria-[disabled=false]:hover:text-foreground focus-visible:focus-ring -mr-2.5 -ml-2.5 flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded-md outline-none aria-disabled:cursor-default aria-disabled:opacity-50"
                      onPointerDown={(pointer) =>
                        !isAlone && dragControls.start(pointer)
                      }
                      onKeyDown={(key) => {
                        const delta = { ArrowDown: 1, ArrowUp: -1 }[key.key]
                        if (
                          delta &&
                          !(delta < 0 ? isFirst : isLast) &&
                          !key.altKey
                        ) {
                          key.preventDefault()
                          onMove(delta)
                        }
                      }}
                    />
                  }
                >
                  <HugeiconsIcon icon={DragDropVerticalIcon} strokeWidth={2} />
                </TooltipTrigger>
                <TooltipContent>{label}</TooltipContent>
              </Tooltip>
            }
            icon={<ProviderIcon provider={provider} />}
            iconVariant="avatar"
            title={
              provider.kind === 'agent' ? <span data-mask>{name}</span> : name
            }
            description={getProviderDescription(provider, isLocal)}
          />
        }
      >
        <Switch
          size="sm"
          aria-label={`Use ${name}`}
          checked={
            toggle.isPending ? toggle.variables.enabled : provider.enabled
          }
          onCheckedChange={(enabled) =>
            toggle.mutate({ enabled, id: provider.id })
          }
        />
        <AppMenuButton variant="muted" items={items} />
      </AppContextMenu>
      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {kind === 'agent' ? <span data-mask>{name}</span> : name}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {kind === 'agent'
                ? `The chat stops using it${isLocal ? ', and it leaves this computer' : ''}.`
                : 'The chat stops using it, and the key you saved for it is deleted.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline">Cancel</AlertDialogCancel>
            <AlertDialogCancel
              variant="destructive"
              onClick={() => remove.mutate({ id: provider.id })}
            >
              Remove
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Reorder.Item>
  )
}
