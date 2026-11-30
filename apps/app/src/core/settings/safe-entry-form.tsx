import { SAFE_ENTRY_NAME, SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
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
import { type } from 'arktype'

import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

const FORM_ID = 'safe-entry-form'

const safeEntrySchema = (taken: string[]) =>
  type({
    name: type('string').narrow((name, ctx) => {
      if (!SAFE_ENTRY_NAME.test(name)) {
        return ctx.reject({
          message: 'Use up to 64 letters, digits, _ or -, with no spaces.',
        })
      }
      return (
        !taken.includes(name) ||
        ctx.reject({
          message:
            'An entry already has this name. To change its value, use Replace value in its menu.',
        })
      )
    }),
    value: type(
      `${SAFE_VALUE_LENGTH.min} <= string <= ${SAFE_VALUE_LENGTH.max}`
    ).configure({
      message: `Enter ${SAFE_VALUE_LENGTH.min} to ${SAFE_VALUE_LENGTH.max} characters.`,
    }),
  })

export const SafeEntryForm = ({
  name,
  onSaved,
  taken,
}: {
  name: string | null
  onSaved: () => void
  taken: string[]
}) => {
  const { error, isPending, mutate } = useMutation({
    ...orpc.account.safeEntries.set.mutationOptions(),
    meta: { event: 'safe_entry_added' },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.account.safeEntries.list.key(),
      })
      onSaved()
    },
  })
  const schema = safeEntrySchema(name ? [] : taken)
  const form = useAppForm({
    defaultValues: { name: name ?? '', value: '' },
    onSubmit: ({ value }) => {
      mutate(value)
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {name ? 'Replace value' : 'Add to safe storage'}
        </DialogTitle>
        <DialogDescription>
          The AI sees only the name and writes it into a statement, which waits
          for your Run. Tamery puts the value in as the statement runs and hides
          it from the AI. The value is stored encrypted and never shown again.
        </DialogDescription>
      </DialogHeader>
      <Form form={form} id={FORM_ID}>
        <div className="flex flex-col gap-3">
          <form.AppField name="name">
            {(field) => (
              <field.Field>
                <field.Label>Name</field.Label>
                <field.Input
                  autoFocus={!name}
                  autoComplete="off"
                  data-mask
                  disabled={!!name}
                  placeholder="Card"
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="value">
            {(field) => (
              <field.Field>
                <field.Label>Value</field.Label>
                <field.PasswordInput
                  autoFocus={!!name}
                  autoComplete="off"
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
          <LoadingContent loading={isPending}>
            {name ? 'Replace' : 'Add'}
          </LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}
