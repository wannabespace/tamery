import { Delete02Icon, PencilEdit01Icon } from '@hugeicons/core-free-icons'
import type { ListSafeEntries } from '@tamery/api-contract/safe-storage/list-safe-entries'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { useMutation } from '@tanstack/react-query'
import { format } from 'date-fns'
import type { Rpc } from 'effect/rpc'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

export const SafeEntryRow = ({
  entry: { createdAt, name },
  onReplace,
}: {
  entry: Rpc.Success<typeof ListSafeEntries>[number]
  onReplace: () => void
}) => {
  const remove = useMutation({
    ...rpc.RemoveSafeEntry.mutationOptions(),
    meta: { event: 'safe_entry_removed' },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: rpc.ListSafeEntries.key(),
      }),
  })
  const items: AppMenuNode[] = [
    { icon: PencilEdit01Icon, label: 'Replace value', onSelect: onReplace },
    { type: 'separator' },
    {
      icon: Delete02Icon,
      label: 'Remove',
      onSelect: () => remove.mutate({ name }),
      variant: 'destructive',
    },
  ]

  return (
    <AppContextMenu
      items={items}
      render={
        <SettingsRow
          title={<span data-mask>{name}</span>}
          description={`Added ${format(createdAt, 'PP')}`}
        />
      }
    >
      <AppMenuButton variant="muted" items={items} />
    </AppContextMenu>
  )
}
