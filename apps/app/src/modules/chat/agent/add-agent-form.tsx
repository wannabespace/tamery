import { getAgentFamily } from '@tamery/shared/ai/provider'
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
import { parse } from 'shell-quote'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'
import { refreshAi } from '~/core/settings/refresh-ai'

import { addAgent } from './agents'

const commandWords = (command: string) =>
  parse(command.trim(), (name) => `$${name}`)

const schema = z.object({
  command: z
    .string()
    .regex(/\S/u, { error: 'Enter the command.' })
    .refine(
      (command) =>
        commandWords(command).every((word) => typeof word === 'string'),
      { error: 'Enter one command: pipes, redirects and globs cannot run.' }
    ),
  name: z.string().regex(/\S/u, { error: 'Name the agent.' }),
})

export const AddAgentForm = ({ onAdded }: { onAdded: () => void }) => {
  const { error, isPending, mutate } = useMutation({
    meta: {
      event: 'ai_provider_added',
      properties: { kind: 'agent', preset: null },
    },
    mutationFn: (value: { command: string; name: string }) => {
      const words = commandWords(value.command).filter(
        (word) => typeof word === 'string'
      )
      const [command = '', ...args] = words
      const name = value.name.trim()
      return Effect.runPromise(
        addAgent((acp) => acp.add({ args, command, name }), {
          family: getAgentFamily(words),
          name,
        })
      )
    },
    onSuccess: async (agents) => {
      if (agents) {
        await refreshAi()
      }
    },
  })
  const form = useAppForm({
    defaultValues: { command: '', name: '' },
    onSubmit: ({ value }) =>
      mutate(value, { onSuccess: (agents) => agents && onAdded() }),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>Add an agent</DialogTitle>
        <DialogDescription>
          Tamery starts the command on this computer when you chat with the
          agent, and asks you to confirm it first. Adding starts it once to
          check that it works. It stays on this computer.{' '}
          <a
            href={`${import.meta.env.VITE_PUBLIC_DOCS_URL}/features/your-own-agent#add-an-agent`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => posthog.capture('agent_docs_opened')}
          >
            See how
          </a>
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <form.AppField name="name">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input
                autoFocus
                autoComplete="off"
                placeholder="My agent"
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
                placeholder="npx my-agent --acp"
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
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="wrap-anywhere">
              {error.message}
            </AlertDescription>
          </Alert>
        )}
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={isPending}>
          <LoadingContent loading={isPending}>Add</LoadingContent>
        </Button>
      </DialogFooter>
    </Form>
  )
}
