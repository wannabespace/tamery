import { Folder01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useMutation, useQuery } from '@tanstack/react-query'

import { queryClient, trackMutation } from '~/core/api/query-client'
import { useTabContext } from '~/core/connection/route'

import { folderQuery } from './folder'

const ChatFolder = ({ connectionId }: { connectionId: string }) => {
  const query = folderQuery(connectionId)
  const { data: folder } = useQuery(query)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: query.queryKey })
  const pick = useMutation(
    trackMutation(
      'ai_chat_folder_picked',
      (_, picked) => ({ cancelled: !picked }),
      {
        mutationFn: async () =>
          (await window.electron?.folders.pick(connectionId)) ?? null,
        mutationKey: ['electron', 'chat-folder-pick'],
        onSuccess: refresh,
      }
    )
  )
  const remove = useMutation({
    meta: { event: 'ai_chat_folder_removed' },
    mutationFn: async () => await window.electron?.folders.clear(connectionId),
    mutationKey: ['electron', 'chat-folder-clear'],
    onSuccess: refresh,
  })
  const forget = useMutation({
    meta: { event: 'ai_chat_folder_outside_forgotten' },
    mutationFn: async () => await window.electron?.folders.forget(),
    mutationKey: ['electron', 'chat-folder-forget'],
    onSuccess: refresh,
  })

  if (!folder) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <InputGroupButton
              size="icon-xs"
              variant="ghost-muted"
              aria-label="Choose a folder"
              disabled={pick.isPending}
              onClick={() => pick.mutate()}
            />
          }
        >
          <HugeiconsIcon icon={Folder01Icon} strokeWidth={2} />
        </TooltipTrigger>
        <TooltipContent side="top">
          Choose a folder the agent can work in
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            variant="ghost-muted"
            aria-label={`Folder: ${folder.name}`}
            className="min-w-0"
          />
        }
      >
        <HugeiconsIcon icon={Folder01Icon} strokeWidth={2} />
        <span data-mask className="max-w-32 truncate">
          {folder.name}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel data-mask className="truncate">
            {folder.path}
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={() => pick.mutate()}>
            Choose Another Folder…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => remove.mutate()}>
            Remove Folder
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {folder.allowed.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Always allowed outside it</DropdownMenuLabel>
              {folder.allowed.map((allowed) => (
                <DropdownMenuLabel key={allowed} data-mask className="truncate">
                  {allowed}
                </DropdownMenuLabel>
              ))}
              <DropdownMenuItem onClick={() => forget.mutate()}>
                Forget Allowed Folders
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const FolderPicker = () => {
  const { connectionResource } = useTabContext()
  return (
    window.electron && (
      <ChatFolder connectionId={connectionResource.connectionId} />
    )
  )
}
