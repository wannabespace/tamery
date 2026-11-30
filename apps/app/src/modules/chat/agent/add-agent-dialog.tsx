import { getAgentFamily } from '@tamery/shared/ai-provider'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { type } from 'arktype'

import { refreshAi } from '~/core/settings/refresh-ai'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { agentsQuery } from './agents'

const FORM_ID = 'add-agent-form'

const AddAgentForm = ({ onAdded }: { onAdded: () => void }) => {
  const { error, isPending, mutate } = useMutation({
    mutationFn: async (value: { command: string; name: string }) => {
      const words = value.command.trim().split(/\s+/u)
      const [command = '', ...args] = words
      const name = value.name.trim()
      const agents = await window.electron?.acp.add({ args, command, name })
      const added = agents?.at(-1)
      if (!agents || !added) {
        return agents
      }
      const linked = orpc.account.aiProviders.add.call({
        agentId: added.id,
        family: getAgentFamily(words),
        kind: 'agent',
        name,
      })
      // WARN: A command the list never got would run code with no row to show or remove it.
      await linked.catch(() => window.electron?.acp.remove(added.id))
      await linked
      queryClient.setQueryData(agentsQuery.queryKey, agents)
      return agents
    },
    onSettled: (agents, failure) => {
      if (agents !== null) {
        posthog.capture('ai_provider_added', {
          kind: 'agent',
          success: !failure,
        })
      }
    },
    onSuccess: async (agents) => {
      if (agents) {
        await refreshAi()
        onAdded()
      }
    },
  })
  const form = useAppForm({
    defaultValues: { command: '', name: '' },
    onSubmit: ({ value }) => mutate(value),
    validators: {
      onChange: type({
        command: type(/\S/u).configure({ message: 'Enter the command.' }),
        name: type(/\S/u).configure({ message: 'Name the agent.' }),
      }),
    },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add an agent</DialogTitle>
        <DialogDescription>
          Tamery starts the command on this computer when you chat with the
          agent, and asks you to confirm it first. It stays on this computer.
        </DialogDescription>
      </DialogHeader>
      <Form id={FORM_ID} form={form}>
        <div className="flex flex-col gap-3">
          <form.AppField name="name">
            {(field) => (
              <field.Field>
                <field.Label>Name</field.Label>
                <field.Input
                  autoFocus
                  autoComplete="off"
                  placeholder="Claude Code"
                  data-mask
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="command">
            {(field) => (
              <field.Field>
                <field.Label>Command</field.Label>
                <field.Input
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="npx @agentclientprotocol/claude-agent-acp"
                  data-mask
                />
              </field.Field>
            )}
          </form.AppField>
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="wrap-anywhere">
                {error.message}
              </AlertDescription>
            </Alert>
          )}
        </div>
      </Form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" form={FORM_ID} disabled={isPending}>
          <LoadingContent loading={isPending}>Add</LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}

export const AddAgentDialog = ({
  onClose,
  open,
}: {
  onClose: () => void
  open: boolean
}) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent>
      <AddAgentForm onAdded={onClose} />
    </DialogContent>
  </Dialog>
)
