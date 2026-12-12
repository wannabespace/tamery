import {
  ArrowDown02Icon,
  ArrowUp02Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  PencilEdit01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { isAiKeyProvider } from '@tamery/shared/ai/provider'
import { RemoveDialog } from '@tamery/ui/components/custom/remove-dialog'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/utils/cn'
import { useMutation } from '@tanstack/react-query'
import { Reorder, useDragControls } from 'motion/react'
import { useState } from 'react'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import type { AiProvider } from '~/core/user/ai-providers'
import { agentsQuery } from '~/modules/chat/agent/agents'
import { chatProviderPinsValue } from '~/modules/chat/stores'
import { REORDER_TRANSITION } from '~/utils/reorder'

import type { KeyKind } from './ai-key-form'
import {
  getProviderDescription,
  getProviderName,
} from './ai-provider-description'
import type { AgentReach } from './ai-provider-description'
import { ProviderIcon } from './ai-provider-icon'
import { ProviderLimits } from './provider-limits'
import { AI_PROVIDERS_SCOPE, refreshAi } from './refresh-ai'
import { useProviderLimits } from './use-provider-limits'

export const ProviderRow = ({
  isFirst,
  isLast,
  isReordering,
  onDragEnd,
  onMove,
  onEdit,
  provider,
  reach,
}: {
  isFirst: boolean
  isLast: boolean
  isReordering: boolean
  onDragEnd: () => void
  onMove: (delta: number) => void
  onEdit: (kind: KeyKind) => void
  provider: AiProvider
  reach: AgentReach
}) => {
  const isLocal = reach === 'here'
  const name = getProviderName(provider)
  const label = 'Drag or press ↑ ↓ to reorder'
  const dragControls = useDragControls()
  const [isDragging, setIsDragging] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const event = { properties: { kind: provider.kind } }
  const remove = useMutation({
    ...rpc.RemoveAiProvider.mutationOptions(),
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
    ...rpc.SetAiProviderEnabled.mutationOptions(),
    meta: { event: 'ai_provider_toggled', ...event },
    scope: AI_PROVIDERS_SCOPE,
    onSuccess: refreshAi,
  })
  const limits = useProviderLimits(provider, isLocal)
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
            label: 'Edit…',
            onSelect: () => onEdit(kind),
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
      transition={{
        layout: isReordering ? REORDER_TRANSITION : { duration: 0 },
      }}
      className={cn(
        'group/row border-foreground/6 relative border-b last:border-b-0',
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
      {!(isFirst && isLast) && (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label={label}
                className="text-muted-foreground hover:text-foreground focus-visible:focus-ring absolute top-1/2 left-0 flex h-6 w-3.5 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-md opacity-0 outline-none group-hover/row:opacity-100 focus-visible:opacity-100"
                onPointerDown={(pointer) => dragControls.start(pointer)}
                onKeyDown={(key) => {
                  const delta = { ArrowDown: 1, ArrowUp: -1 }[key.key]
                  if (delta && !(delta < 0 ? isFirst : isLast) && !key.altKey) {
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
      )}
      <AppContextMenu
        items={items}
        render={
          <SettingsRow
            icon={<ProviderIcon provider={provider} />}
            iconVariant="avatar"
            title={provider.name ? <span data-mask>{name}</span> : name}
            description={getProviderDescription(
              provider,
              reach,
              limits?.limits ?? null
            )}
          />
        }
      >
        {limits && <ProviderLimits name={name} state={limits} />}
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
      <RemoveDialog
        open={isConfirming}
        title={
          <>Remove {provider.name ? <span data-mask>{name}</span> : name}</>
        }
        description={
          kind === 'agent'
            ? `The chat stops using it${isLocal ? ', and it leaves this computer' : ''}.`
            : 'The chat stops using it, and the key you saved for it is deleted.'
        }
        onClose={() => setIsConfirming(false)}
        onRemove={() => remove.mutate({ id: provider.id })}
      />
    </Reorder.Item>
  )
}
