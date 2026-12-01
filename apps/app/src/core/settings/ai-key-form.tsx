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
import { Field, FieldLabel } from '@tamery/ui/components/field'
import { Input } from '@tamery/ui/components/input'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { orpc } from '~/lib/orpc'

import { refreshAi } from './refresh-ai'

export type KeyKind = AiKeyProvider | 'endpoint'

export const AiKeyForm = ({
  kind,
  onSaved,
  replaces,
}: {
  kind: KeyKind
  onSaved: () => void
  replaces: boolean
}) => {
  const [key, setKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const isEndpoint = kind === 'endpoint'
  const name = isEndpoint ? CUSTOM_ENDPOINT : AI_KEY_PROVIDERS[kind]
  const { error, isPending, mutate } = useMutation({
    ...orpc.account.aiProviders.add.mutationOptions(),
    meta: { event: 'ai_provider_added', properties: { kind } },
    onSuccess: async () => {
      await refreshAi()
      onSaved()
    },
  })
  const isReady = isEndpoint ? !!baseUrl.trim() && !!model.trim() : !!key.trim()

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {replaces ? `Replace ${name}` : `Add ${name}`}
        </DialogTitle>
        <DialogDescription>
          {isEndpoint
            ? 'Any OpenAI-compatible API at a public HTTPS address. It answers when Auto is picked, and gets one short request now to check it.'
            : `${name} gets one short request to check the key, billed to it.`}{' '}
          The key is stored encrypted and never shown again.
        </DialogDescription>
      </DialogHeader>
      <form
        id="ai-key-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          mutate(
            isEndpoint
              ? { baseUrl, key: key.trim() || null, kind, model }
              : { key, kind }
          )
        }}
      >
        {isEndpoint && (
          <>
            <Field>
              <FieldLabel htmlFor="ai-endpoint-url">Base URL</FieldLabel>
              <Input
                autoFocus
                data-mask
                id="ai-endpoint-url"
                variant="code"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://api.example.com/v1"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ai-endpoint-model">Model</FieldLabel>
              <Input
                data-mask
                id="ai-endpoint-model"
                variant="code"
                autoComplete="off"
                spellCheck={false}
                placeholder="llama-4-70b"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              />
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor="ai-key">
            {isEndpoint ? 'API key (optional)' : 'API key'}
          </FieldLabel>
          <Input
            autoFocus={!isEndpoint}
            data-mask
            id="ai-key"
            type="password"
            variant="code"
            autoComplete="off"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="wrap-anywhere">
              {error.message}
            </AlertDescription>
          </Alert>
        )}
      </form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button
          type="submit"
          form="ai-key-form"
          disabled={isPending || !isReady}
        >
          <LoadingContent loading={isPending}>
            {replaces ? 'Replace' : 'Add'}
          </LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}
