import { AI_MEMORY_LIMIT } from '@tamery/ai/memory'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { smallItemInsetClassName } from '@tamery/ui/components/item'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { cn } from '@tamery/ui/utils/cn'
import { useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { aiMemoryQueryOptions } from '~/core/user/ai-memory'

const LIMIT = AI_MEMORY_LIMIT.toLocaleString('en')

const schema = z.object({
  memory: z
    .string()
    .max(AI_MEMORY_LIMIT, { error: `Keep it under ${LIMIT} characters.` }),
})

const MemoryForm = ({ memory }: { memory: string }) => {
  const { error, isPending, mutate } = useMutation({
    ...rpc.SetAiMemory.mutationOptions(),
    meta: { event: 'ai_memory_edited' },
    onSuccess: (_, sent) =>
      queryClient.setQueryData(aiMemoryQueryOptions.queryKey, sent.memory),
  })
  const form = useAppForm({
    defaultValues: { memory },
    onSubmit: ({ value }) => {
      mutate({ memory: value.memory.trim() })
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <SettingsGroup title="Memory">
        <SettingsRow
          title="What Tamery AI remembers"
          description={`It reads this in every chat and rewrites it as it learns, dropping what went stale to stay under ${LIMIT} characters. Edit or clear it anytime.`}
        >
          <form.Subscribe
            selector={(state) => state.values.memory.trim() !== memory}
          >
            {(changed) => (
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={isPending || !changed}
              >
                <LoadingContent loading={isPending}>Save</LoadingContent>
              </Button>
            )}
          </form.Subscribe>
        </SettingsRow>
        <div className={cn(smallItemInsetClassName, 'py-3')}>
          <form.AppField name="memory">
            {(field) => (
              <field.Textarea
                aria-label="Memory"
                data-mask
                placeholder="Empty for now. Tamery AI adds your preferences and facts about your data as it learns them, or write your own."
                rows={6}
              />
            )}
          </form.AppField>
        </div>
      </SettingsGroup>
      {error && (
        <Alert variant="error">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}
    </Form>
  )
}

export const AiMemorySettings = () => {
  const { data } = useQuery(aiMemoryQueryOptions)
  return data !== undefined && <MemoryForm key={data} memory={data} />
}
