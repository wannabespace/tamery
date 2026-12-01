import { Delete02Icon, PencilEdit01Icon } from '@hugeicons/core-free-icons'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { useMutation } from '@tanstack/react-query'
import { format } from 'date-fns'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import type { ORPCOutputs } from '~/lib/orpc'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

export const SafeEntryRow = ({
  entry: { createdAt, name },
  onReplace,
}: {
  entry: ORPCOutputs['account']['safeEntries']['list'][number]
  onReplace: () => void
}) => {
  const remove = useMutation({
    ...orpc.account.safeEntries.remove.mutationOptions(),
    meta: { event: 'safe_entry_removed' },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: orpc.account.safeEntries.list.key(),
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
