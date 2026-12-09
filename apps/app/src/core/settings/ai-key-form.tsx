import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AiKeyProvider } from '@tamery/shared/ai/provider'
import { AI_KEY_PROVIDERS, CUSTOM_ENDPOINT } from '@tamery/shared/ai/provider'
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
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { rpc } from '~/core/api/rpc'
import type { AiProvider } from '~/core/user/ai-providers'

import { refreshAi } from './refresh-ai'

export type KeyKind = AiKeyProvider | 'endpoint'

const filled = (error: string) => z.string().regex(/\S/u, { error })

const schemas = {
  endpoint: z.object({
    baseUrl: filled('Enter the base URL.'),
    key: z.string(),
    model: filled('Enter the model.'),
    name: z.string(),
  }),
  edit: z.object({
    baseUrl: z.string(),
    key: z.string(),
    model: z.string(),
    name: z.string(),
  }),
  key: z.object({
    baseUrl: z.string(),
    key: filled('Paste the key.'),
    model: z.string(),
    name: z.string(),
  }),
}

export const AiKeyForm = ({
  kind,
  onSaved,
  provider = null,
}: {
  kind: KeyKind
  onSaved: () => void
  provider?: AiProvider | null
}) => {
  const isEndpoint = kind === 'endpoint'
  const defaultName = isEndpoint ? CUSTOM_ENDPOINT : AI_KEY_PROVIDERS[kind]
  const event = { properties: { kind }, silent: true }
  const add = useMutation({
    ...rpc.AddAiProvider.mutationOptions(),
    meta: { event: 'ai_provider_added', ...event },
    onSuccess: refreshAi,
  })
  const update = useMutation({
    ...rpc.UpdateAiProvider.mutationOptions(),
    meta: { event: 'ai_provider_updated', ...event },
    onSuccess: refreshAi,
  })
  const { error, isPending } = provider ? update : add
  const keySchema = provider ? schemas.edit : schemas.key
  const schema = isEndpoint ? schemas.endpoint : keySchema
  const opening = {
    baseUrl: provider?.baseUrl ?? '',
    key: '',
    model: provider?.model ?? '',
    name: provider?.name ?? defaultName,
  }
  const form = useAppForm({
    defaultValues: opening,
    onSubmit: ({ value }) => {
      const typed = value.name.trim()
      const name = typed === defaultName ? null : typed || null
      const key = value.key.trim() || null
      if (provider) {
        update.mutate(
          {
            baseUrl: isEndpoint ? value.baseUrl : null,
            id: provider.id,
            key,
            model: isEndpoint ? value.model : null,
            name,
          },
          { onSuccess: onSaved }
        )
        return
      }
      add.mutate(
        isEndpoint
          ? { baseUrl: value.baseUrl, key, kind, model: value.model, name }
          : { key: value.key, kind, name },
        { onSuccess: onSaved }
      )
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>
          {provider ? (
            <>
              Edit{' '}
              <span data-mask={provider.name ? true : undefined}>
                {provider.name ?? defaultName}
              </span>
            </>
          ) : (
            `Add ${defaultName}`
          )}
        </DialogTitle>
        <DialogDescription>
          {isEndpoint
            ? 'Any OpenAI-compatible API at a public HTTPS address. It answers when Auto is picked, and gets one short request to check it.'
            : `${defaultName} gets one short request to check the key, billed to it.`}{' '}
          The key is stored encrypted and never shown again.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <form.AppField name="name">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input
                data-mask
                autoComplete="off"
                placeholder={defaultName}
              />
            </field.Field>
          )}
        </form.AppField>
        {isEndpoint && (
          <>
            <form.AppField name="baseUrl">
              {(field) => (
                <field.Field>
                  <field.Label>Base URL</field.Label>
                  <field.Input
                    autoFocus
                    data-mask
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://api.example.com/v1"
                  />
                </field.Field>
              )}
            </form.AppField>
            <form.AppField name="model">
              {(field) => (
                <field.Field>
                  <field.Label>Model</field.Label>
                  <field.Input
                    data-mask
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="llama-4-70b"
                  />
                </field.Field>
              )}
            </form.AppField>
          </>
        )}
        <form.AppField name="key">
          {(field) => (
            <field.Field>
              <field.Label>API key</field.Label>
              <field.PasswordInput
                autoFocus={!isEndpoint && !provider}
                autoComplete="off"
                data-mask
                placeholder={
                  provider ? 'Leave empty to keep the saved key' : undefined
                }
              />
            </field.Field>
          )}
        </form.AppField>
        {error && (
          <Alert variant="error">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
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
        <form.Subscribe
          selector={({ values }) =>
            !provider ||
            values.key.trim() !== '' ||
            values.name.trim() !== opening.name ||
            values.baseUrl.trim() !== opening.baseUrl ||
            values.model.trim() !== opening.model
          }
        >
          {(changed) => (
            <Button type="submit" disabled={isPending || !changed}>
              <LoadingContent loading={isPending}>
                {provider ? 'Save' : 'Add'}
              </LoadingContent>
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}
