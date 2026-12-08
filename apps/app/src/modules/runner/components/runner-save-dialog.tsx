import { Button } from '@tamery/ui/components/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { FieldDescription } from '@tamery/ui/components/field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import { SecureRandom } from 'effect/crypto'
import { useImperativeHandle, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'
import { mutateOffline, useCollections } from '~/core/collections'
import { useTabContext } from '~/core/connection/route'

import type { Query } from '../sync'

type SaveRequest =
  | { kind: 'statement'; sql: string }
  | { kind: 'tab'; sql: string }
  | { kind: 'rename'; query: Query }

const TITLES: Record<SaveRequest['kind'], string> = {
  rename: 'Rename saved query',
  statement: 'Save statement',
  tab: 'Save tab as query',
}

const DESCRIPTIONS: Record<SaveRequest['kind'], string> = {
  rename: 'Only the name changes. The SQL stays as it was saved.',
  statement:
    'Saves the statement at the caret as a new query. Open it later from Saved in the toolbar.',
  tab: 'Saves everything in this tab as one query for this connection. Open it later from Saved in the toolbar.',
}

const schema = z.custom<{ name: string }>().and(
  z.object({
    name: z.string().regex(/\S/u, { error: 'Give the query a name.' }),
  })
)

const SaveForm = ({
  onDone,
  request,
}: {
  onDone: () => void
  request: SaveRequest
}) => {
  const { queriesCollection } = useCollections()
  const { connectionResource } = useTabContext()
  const sql = request.kind === 'rename' ? '' : request.sql
  const empty = request.kind !== 'rename' && !sql.trim()
  const form = useAppForm({
    defaultValues: {
      name: request.kind === 'rename' ? request.query.name : '',
    },
    onSubmit: ({ value }) => {
      const name = value.name.trim()
      if (request.kind === 'rename') {
        mutateOffline(() =>
          queriesCollection.update(request.query.id, (draft) => {
            draft.name = name
            draft.updatedAt = new Date()
          })
        )
        posthog.capture('saved_query_renamed')
        toast.success(`Renamed to "${name}"`)
      } else {
        mutateOffline(() =>
          queriesCollection.insert({
            connectionResourceId: connectionResource.id,
            createdAt: new Date(),
            id: SecureRandom.uuidV7Unsafe(),
            name,
            query: sql,
            updatedAt: new Date(),
          })
        )
        posthog.capture('query_saved')
        toast.success(`Saved "${name}"`)
      }
      onDone()
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>{TITLES[request.kind]}</DialogTitle>
        <DialogDescription>{DESCRIPTIONS[request.kind]}</DialogDescription>
      </DialogHeader>
      <form.AppField name="name">
        {(field) => (
          <field.Field>
            <field.Label>Name</field.Label>
            <field.Input
              data-mask
              placeholder="Active users this week"
              spellCheck={false}
              autoComplete="off"
              autoFocus
            />
            {empty && (
              <FieldDescription>There is no SQL to save yet.</FieldDescription>
            )}
          </field.Field>
        )}
      </form.AppField>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={empty}>
          {request.kind === 'rename' ? 'Rename' : 'Save'}
        </Button>
      </DialogFooter>
    </Form>
  )
}

export const RunnerSaveDialog = ({
  ref,
}: {
  ref: React.RefObject<{ open: (request: SaveRequest) => void } | null>
}) => {
  const [request, setRequest] = useState<SaveRequest | null>(null)
  const { shown, ...popup } = usePopupValue(request)

  useImperativeHandle(ref, () => ({ open: setRequest }))

  return (
    <Dialog {...popup} onOpenChange={(open) => !open && setRequest(null)}>
      <DialogContent>
        {shown && <SaveForm request={shown} onDone={() => setRequest(null)} />}
      </DialogContent>
    </Dialog>
  )
}
