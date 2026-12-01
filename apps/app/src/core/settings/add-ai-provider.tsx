import { AiNetworkIcon, ApiIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AiKeyProvider } from '@tamery/shared/ai-provider'
import { AI_KEY_PROVIDERS, CUSTOM_ENDPOINT } from '@tamery/shared/ai-provider'
import { objectEntries } from '@tamery/shared/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import type { ReactElement, ReactNode } from 'react'

import type { AiProvider } from '~/core/user/ai-providers'

export type AddedKind = AiKeyProvider | 'agent' | 'endpoint'

export const AddProvider = ({
  children,
  onPick,
  providers,
  trigger,
}: {
  children: ReactNode
  onPick: (kind: AddedKind) => void
  providers: AiProvider[]
  trigger: ReactElement
}) => {
  const isAdded = (kind: AddedKind) =>
    providers.some((provider) => provider.kind === kind)
  const keys = objectEntries(AI_KEY_PROVIDERS).filter(
    ([kind]) => !isAdded(kind)
  )
  const canAddEndpoint = !isAdded('endpoint')
  if (keys.length === 0 && !canAddEndpoint && !window.electron) {
    return null
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {keys.length > 0 && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>API key</DropdownMenuLabel>
            {keys.map(([kind, name]) => (
              <DropdownMenuItem key={kind} onClick={() => onPick(kind)}>
                <AiProviderIcon provider={name} />
                {name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
        {(canAddEndpoint || window.electron) && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>Other</DropdownMenuLabel>
            {canAddEndpoint && (
              <DropdownMenuItem onClick={() => onPick('endpoint')}>
                <HugeiconsIcon icon={ApiIcon} strokeWidth={2} />
                {CUSTOM_ENDPOINT}
              </DropdownMenuItem>
            )}
            {window.electron && (
              <DropdownMenuItem onClick={() => onPick('agent')}>
                <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />
                Coding agent
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
