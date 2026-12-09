import { Refresh01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { Button } from '@tamery/ui/components/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { queryClient } from '~/core/api/query-client'

import { mcpClientsQuery, mcpStatusQuery } from './use-mcp-server'

export const RegenerateToken = () => {
  const [open, setOpen] = useState(false)
  const { mutate: regenerate } = useMutation({
    meta: { event: 'mcp_token_regenerated' },
    mutationFn: async () => await window.electron?.mcp.regenerateToken(),
    mutationKey: ['electron', 'mcp-token'],
    onSuccess: (next) => {
      queryClient.setQueryData(mcpStatusQuery.queryKey, next)
      void queryClient.invalidateQueries(mcpClientsQuery)
      setOpen(false)
    },
  })

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label="Regenerate token"
              onClick={() => setOpen(true)}
            >
              <HugeiconsIcon icon={Refresh01Icon} />
            </Button>
          }
        />
        <TooltipContent side="bottom">Regenerate token</TooltipContent>
      </Tooltip>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate the access token?</AlertDialogTitle>
            <AlertDialogDescription>
              Every client using the current token loses access until you paste
              the new one into its config.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => regenerate()}
            >
              Regenerate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
