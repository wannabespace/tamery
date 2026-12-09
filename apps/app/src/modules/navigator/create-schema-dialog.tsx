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
import { useMutation, useQuery } from '@tanstack/react-query'
import { createRef, useImperativeHandle, useState } from 'react'
import { z } from 'zod'

import { queryClient } from '~/core/api/query-client'
import { submittedName } from '~/core/catalog/engine-name'
import { useConnectionContext } from '~/core/connection/route'
import { createSchemaQuery } from '~/core/queries/schemas/create'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'
import { runtime } from '~/core/runtime/runtime'
import { whenValid } from '~/utils/form'

import { createTableDialogRef } from './create-table-dialog'

export const createSchemaDialogRef = createRef<{ create: () => void }>()

export const SchemaForm = ({
  error,
  isTaken,
  onSubmit,
  pending,
  schema: current,
}: {
  error: Error | null
  isTaken: (name: string) => boolean
  onSubmit: (name: string) => void
  pending: boolean
  schema?: string
}) => {
  const { dialect } = useConnectionContext()
  const stored = (name: string) =>
    submittedName(dialect, name, current ? { name: current } : null)
  const schema = z.custom<{ name: string }>().and(
    z
      .object({
        name: z.string().regex(/\S/u, { error: 'Give the schema a name.' }),
      })
      .refine(
        ({ name }) => stored(name) === current || !isTaken(stored(name)),
        {
          error: 'A schema with this name already exists',
          path: ['name'],
          ...whenValid,
        }
      )
  )
  const form = useAppForm({
    defaultValues: { name: current ?? '' },
    onSubmit: ({ value }) => {
      if (stored(value.name) !== current) {
        onSubmit(stored(value.name))
      }
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>{current ? 'Rename schema' : 'New schema'}</DialogTitle>
        <DialogDescription data-mask={!!current || undefined}>
          {current ?? 'Its first table is created right after.'}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <form.AppField name="name">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input
                autoFocus
                spellCheck={false}
                autoComplete="off"
                data-mask
              />
            </field.Field>
          )}
        </form.AppField>
        {error && (
          <Alert variant="destructive">
            <AlertDescription data-mask className="wrap-break-word">
              {error.message}
            </AlertDescription>
          </Alert>
        )}
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={pending}>
          <LoadingContent loading={pending}>
            {current ? 'Rename' : 'Create schema'}
          </LoadingContent>
        </Button>
      </DialogFooter>
    </Form>
  )
}

export const CreateSchemaDialog = () => {
  const { connectionResource } = useConnectionContext()
  const [open, setOpen] = useState(false)
  const { data: tablesAndSchemas } = useQuery(
    resourceTablesAndSchemasQueryOptions({ connectionResource })
  )

  const {
    error,
    isPending,
    mutate: createSchema,
    reset,
  } = useMutation({
    meta: { event: 'schema_created' },
    mutationFn: async (schema: string) => {
      await runtime.runPromise(
        createSchemaQuery(schema).runOn(connectionResource)
      )
    },
    onSuccess: (_, schema) => {
      setOpen(false)
      queryClient.invalidateQueries(
        resourceTablesAndSchemasQueryOptions({ connectionResource })
      )
      createTableDialogRef.current?.create(schema)
    },
  })

  useImperativeHandle(createSchemaDialogRef, () => ({
    create: () => {
      reset()
      setOpen(true)
    },
  }))

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <SchemaForm
          error={error}
          isTaken={(name) =>
            !!tablesAndSchemas?.schemas.some((schema) => schema.name === name)
          }
          pending={isPending}
          onSubmit={createSchema}
        />
      </DialogContent>
    </Dialog>
  )
}
