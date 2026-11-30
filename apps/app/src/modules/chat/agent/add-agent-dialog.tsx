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

import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { agentsQuery } from './agents'

const FORM_ID = 'add-agent-form'

const AddAgentForm = ({ onAdded }: { onAdded: () => void }) => {
  const { error, isPending, mutate } = useMutation({
    mutationFn: async (value: { command: string; name: string }) => {
      const [command = '', ...args] = value.command.trim().split(/\s+/u)
      return await window.electron?.acp.add({
        args,
        command,
        name: value.name.trim(),
      })
    },
    onSettled: (agents, failure) => {
      if (agents !== null) {
        posthog.capture('acp_agent_added', { success: !failure })
      }
    },
    onSuccess: (agents) => {
      if (agents) {
        queryClient.setQueryData(agentsQuery.queryKey, agents)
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
