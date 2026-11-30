import {
  AiNetworkIcon,
  ApiIcon,
  ArrowDown02Icon,
  ArrowUp02Icon,
  Coins01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  PencilEdit01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  isAiKeyProvider,
  TAMERY_CREDITS,
} from '@tamery/shared/ai-provider'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import { Switch } from '@tamery/ui/components/switch'
import { cn } from '@tamery/ui/lib/utils'
import { useMutation } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Reorder, useDragControls } from 'motion/react'
import { useState } from 'react'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import type { AiProvider } from '~/core/user/ai-providers'
import { useSubscription } from '~/core/user/use-subscription'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'
import { agentsQuery } from '~/modules/chat/agent/agents'

import { refreshAi } from './refresh-ai'

export const getProviderName = (provider: AiProvider) => {
  switch (provider.kind) {
    case 'agent': {
      return provider.name ?? ''
    }
    case 'endpoint': {
      return CUSTOM_ENDPOINT
    }
    case 'tamery': {
      return TAMERY_CREDITS
    }
    default: {
      return AI_KEY_PROVIDERS[provider.kind]
    }
  }
}

const ProviderIcon = ({ provider }: { provider: AiProvider }) => {
  if (provider.kind === 'agent' || provider.kind === 'endpoint') {
    return (
      <HugeiconsIcon
        icon={provider.kind === 'agent' ? AiNetworkIcon : ApiIcon}
        strokeWidth={2}
        className="size-5"
      />
    )
  }
  if (provider.kind === 'tamery') {
    return (
      <HugeiconsIcon icon={Coins01Icon} strokeWidth={2} className="size-5" />
    )
  }
  return (
    <AiProviderIcon
      provider={AI_KEY_PROVIDERS[provider.kind]}
      className="size-5"
    />
  )
}

const statusText = (provider: AiProvider) => {
  const at = provider.statusAt && format(provider.statusAt, 'MMM d, HH:mm')
  switch (provider.status) {
    case 'invalid': {
      return 'The key stopped working. Replace it to use this provider again.'
    }
    case 'limited': {
      return provider.kind === 'tamery'
        ? 'Out of Tamery credits for now.'
        : `Hit its limit${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    case 'unavailable': {
      return `Didn’t answer${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    default: {
      return null
    }
  }
}

const details = (provider: AiProvider, isLocal: boolean) => {
  switch (provider.kind) {
    case 'tamery': {
      return 'Every model, paid with your plan and Tamery credits'
    }
    case 'endpoint': {
      return (
        <>
          <span data-mask>
            {provider.host} · {provider.model}
          </span>
          , answers Auto
        </>
      )
    }
    case 'agent': {
      if (!window.electron) {
        return 'Runs only in the desktop app'
      }
      if (!isLocal) {
        return 'Added on another computer'
      }
      return provider.family
        ? `${provider.family} models, on this computer`
        : 'Answers Auto, on this computer'
    }
    default: {
      return (
        <>
          Key ending in{' '}
          <span data-mask className="font-mono">
            {provider.end}
          </span>
          {provider.kind === 'openrouter'
            ? ', every model'
            : `, ${AI_KEY_PROVIDERS[provider.kind]} models`}
        </>
      )
    }
  }
}

export const ProviderRow = ({
  isFirst,
  isLast,
  isLocal,
  onDragEnd,
  onMove,
  onReplace,
  provider,
}: {
  isFirst: boolean
  isLast: boolean
  isLocal: boolean
  onDragEnd: () => void
  onMove: (delta: number) => void
  onReplace: () => void
  provider: AiProvider
}) => {
  const name = getProviderName(provider)
  const dragControls = useDragControls()
  const { isLoading, subscription } = useSubscription()
  const [isDragging, setIsDragging] = useState(false)
  const remove = useMutation({
    ...orpc.account.aiProviders.remove.mutationOptions(),
    meta: { event: 'ai_provider_removed' },
    onSuccess: async () => {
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
    meta: { event: 'ai_provider_toggled' },
    onSuccess: refreshAi,
  })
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
    ...(isAiKeyProvider(provider.kind) || provider.kind === 'endpoint'
      ? [{ icon: PencilEdit01Icon, label: 'Replace key', onSelect: onReplace }]
      : []),
    ...(provider.kind === 'tamery'
      ? []
      : [
          { type: 'separator' as const },
          {
            icon: Delete02Icon,
            label: 'Remove',
            onSelect: () => remove.mutate({ id: provider.id }),
            variant: 'destructive' as const,
          },
        ]),
  ]
  const status =
    provider.enabled &&
    (provider.kind === 'tamery' && !isLoading && !subscription
      ? 'Needs a Pro plan, so it’s skipped for now.'
      : statusText(provider))

  return (
    <Reorder.Item
      as="div"
      value={provider.id}
      drag="y"
      dragControls={dragControls}
      dragListener={false}
      layout="position"
      transition={{ layout: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
      className={cn(
        'border-foreground/6 relative border-b last:border-b-0',
        isDragging && 'bg-card z-10 shadow-lg'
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
            icon={<ProviderIcon provider={provider} />}
            iconVariant="avatar"
            title={
              provider.kind === 'agent' ? <span data-mask>{name}</span> : name
            }
            description={status || details(provider, isLocal)}
          />
        }
      >
        <IconButton
          icon={DragDropVerticalIcon}
          label="Drag to reorder"
          size="icon-xs"
          variant="ghost-muted"
          onPointerDown={(event) => dragControls.start(event)}
        />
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
    </Reorder.Item>
  )
}
