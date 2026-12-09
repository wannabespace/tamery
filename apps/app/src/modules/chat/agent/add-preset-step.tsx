import type { AgentPreset } from '@tamery/shared/ai/provider'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { useMutation } from '@tanstack/react-query'
import { Effect } from 'effect'

import { refreshAi } from '~/core/settings/refresh-ai'

import { addAgent } from './agents'

export const AddPresetStep = ({
  onAdded,
  preset,
}: {
  onAdded: () => void
  preset: AgentPreset
}) => {
  const { error, isPending, mutate } = useMutation({
    meta: {
      event: 'ai_provider_added',
      properties: { kind: 'agent', preset: preset.id },
    },
    mutationFn: () =>
      Effect.runPromise(addAgent((acp) => acp.addPreset(preset.id), preset)),
    onSuccess: refreshAi,
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add {preset.name}</DialogTitle>
        <DialogDescription>
          {preset.name} answers on your own plan, so it spends no AI credits. It
          runs only on this computer, with your access to files and keys. Adding
          starts it once to check that it works and is signed in.
        </DialogDescription>
      </DialogHeader>
      {error && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            {error.message}
          </AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button
          autoFocus
          disabled={isPending}
          onClick={() => mutate(undefined, { onSuccess: onAdded })}
        >
          <LoadingContent loading={isPending}>Add</LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}
