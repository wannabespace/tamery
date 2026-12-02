import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AiKeyProvider } from '@tamery/shared/ai-provider'
import { AI_KEY_PROVIDERS, CUSTOM_ENDPOINT } from '@tamery/shared/ai-provider'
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

import { orpc } from '~/lib/orpc'

import { refreshAi } from './refresh-ai'

export type KeyKind = AiKeyProvider | 'endpoint'

const FORM_ID = 'ai-key-form'

const filled = (error: string) => z.string().regex(/\S/u, { error })

const schemas = {
  endpoint: z.object({
    baseUrl: filled('Enter the base URL.'),
    key: z.string(),
    model: filled('Enter the model.'),
  }),
  key: z.object({
    baseUrl: z.string(),
    key: filled('Paste the key.'),
    model: z.string(),
  }),
}

export const AiKeyForm = ({
  baseUrl = null,
  kind,
  model = null,
  onSaved,
  replaces,
}: {
  baseUrl?: string | null
  kind: KeyKind
  model?: string | null
  onSaved: () => void
  replaces: boolean
}) => {
  const isEndpoint = kind === 'endpoint'
  const name = isEndpoint ? CUSTOM_ENDPOINT : AI_KEY_PROVIDERS[kind]
  const { error, isPending, mutate } = useMutation({
    ...orpc.account.aiProviders.add.mutationOptions({
      context: { silent: true },
    }),
    meta: { event: 'ai_provider_added', properties: { kind } },
    onSuccess: refreshAi,
  })
  const schema = isEndpoint ? schemas.endpoint : schemas.key
  const form = useAppForm({
    defaultValues: { baseUrl: baseUrl ?? '', key: '', model: model ?? '' },
    onSubmit: ({ value }) =>
      mutate(
        isEndpoint
          ? {
              baseUrl: value.baseUrl,
              key: value.key.trim() || null,
              kind,
              model: value.model,
            }
          : { key: value.key, kind },
        { onSuccess: onSaved }
      ),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {replaces ? `Replace ${name} key` : `Add ${name}`}
        </DialogTitle>
        <DialogDescription>
          {isEndpoint
            ? 'Any OpenAI-compatible API at a public HTTPS address. It answers when Auto is picked, and gets one short request now to check it.'
            : `${name} gets one short request to check the key, billed to it.`}{' '}
          The key is stored encrypted and never shown again.
        </DialogDescription>
      </DialogHeader>
      <Form id={FORM_ID} form={form}>
        <div className="flex flex-col gap-4">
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
                <field.Label>
                  {isEndpoint ? 'API key (optional)' : 'API key'}
                </field.Label>
                <field.PasswordInput
                  autoFocus={!isEndpoint}
                  autoComplete="off"
                  data-mask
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
      </Form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" form={FORM_ID} disabled={isPending}>
          <LoadingContent loading={isPending}>
            {replaces ? 'Replace' : 'Add'}
          </LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}
