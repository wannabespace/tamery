import type { AgentPreset } from '@tamery/shared/ai-provider'
import { getAgentFamily } from '@tamery/shared/ai-provider'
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
import { FieldDescription } from '@tamery/ui/components/field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { Effect } from 'effect'
import { z } from 'zod'

import { refreshAi } from '~/core/settings/refresh-ai'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { agentsQuery } from './agents'

const FORM_ID = 'add-agent-form'

const schema = z.object({
  command: z.string().regex(/\S/u, { error: 'Enter the command.' }),
  name: z.string().regex(/\S/u, { error: 'Name the agent.' }),
})

const addAgent = Effect.fn(function* addAgent(
  value: { command: string; name: string },
  preset?: AgentPreset
) {
  const acp = window.electron?.acp
  if (!acp) {
    return
  }
  const words = value.command.trim().split(/\s+/u)
  const [command = '', ...args] = words
  const name = value.name.trim()
  const agents = yield* Effect.promise(() =>
    preset ? acp.addPreset(preset.name) : acp.add({ args, command, name })
  )
  const added = agents?.at(-1)
  if (!agents || !added) {
    return agents
  }
  yield* Effect.promise(() =>
    orpc.account.aiProviders.add.call({
      agentId: added.id,
      family: preset?.family ?? getAgentFamily(words),
      kind: 'agent',
      name,
    })
  ).pipe(
    // WARN(security): A command the list never got would run code with no row to show or remove it.
    Effect.onError(() =>
      Effect.tryPromise(() => acp.remove(added.id)).pipe(Effect.ignore)
    )
  )
  queryClient.setQueryData(agentsQuery.queryKey, agents)
  return agents
})

export const AddAgentForm = ({
  onAdded,
  preset,
}: {
  onAdded: () => void
  preset?: AgentPreset
}) => {
  const { error, isPending, mutate } = useMutation({
    mutationFn: (value: { command: string; name: string }) =>
      Effect.runPromise(addAgent(value, preset)),
    onSettled: (agents, failure) => {
      if (agents !== null) {
        posthog.capture('ai_provider_added', {
          kind: 'agent',
          preset: preset?.id ?? null,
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
    defaultValues: { command: preset?.command ?? '', name: preset?.name ?? '' },
    onSubmit: ({ value }) => mutate(value),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {preset ? `Add ${preset.name}` : 'Add an agent'}
        </DialogTitle>
        <DialogDescription>
          {preset
            ? `Tamery starts ${preset.name} on this computer when you chat with it, with access to your files and credentials. It stays on this computer.`
            : 'Tamery starts the command on this computer when you chat with the agent, and asks you to confirm it first. It stays on this computer.'}
        </DialogDescription>
      </DialogHeader>
      <Form id={FORM_ID} form={form}>
        <div className="flex flex-col gap-3">
          {!preset && (
            <>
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
                    {field.state.value.trim().startsWith('npx ') && (
                      <FieldDescription>
                        Needs Node.js on this computer, which brings npx.
                      </FieldDescription>
                    )}
                  </field.Field>
                )}
              </form.AppField>
            </>
          )}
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
