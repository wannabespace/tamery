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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import type { ReactNode } from 'react'
import { z } from 'zod'

import { getCapabilities } from '~/core/catalog/capabilities'
import { submittedName } from '~/core/catalog/engine-name'
import { useConnectionContext } from '~/core/connection/route'
import { whenValid } from '~/utils/form'

interface TableTarget {
  name: string
  schema: string
}

export interface TableDialogRequest<Table extends TableTarget = TableTarget> {
  schema: string
  table: Table | null
}

const TableForm = ({
  children,
  description,
  error,
  isTaken,
  noun,
  onSubmit,
  pending,
  request: { schema: initialSchema, table },
  schemas: knownSchemas,
  shortcut,
}: {
  children?: ReactNode
  description?: ReactNode
  error: Error | null
  isTaken: (schema: string, name: string) => boolean
  noun: string
  onSubmit: (schema: string, name: string) => void
  pending: boolean
  request: TableDialogRequest
  schemas: string[]
  shortcut?: ReactNode
}) => {
  const schemas = knownSchemas.includes(initialSchema)
    ? knownSchemas
    : [initialSchema, ...knownSchemas]
  const { dialect } = useConnectionContext()
  const validator = z.custom<TableTarget>().and(
    z
      .object({
        name: z.string().regex(/\S/u, { error: `Give the ${noun} a name.` }),
        schema: z.string(),
      })
      .refine(
        ({ name, schema }) => {
          const stored = submittedName(dialect, name, table)
          return stored === table?.name || !isTaken(schema, stored)
        },
        {
          error: `A ${getCapabilities(dialect).names.table} or view with this name already exists`,
          path: ['name'],
          ...whenValid,
        }
      )
  )
  const form = useAppForm({
    defaultValues: { name: table?.name ?? '', schema: initialSchema },
    onSubmit: ({ value }) =>
      onSubmit(value.schema, submittedName(dialect, value.name, table)),
    validators: { onChange: validator, onMount: validator },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>{table ? `Rename ${noun}` : `New ${noun}`}</DialogTitle>
        <DialogDescription>
          {table ? (
            <span data-mask>{`${table.schema}.${table.name}`}</span>
          ) : (
            description
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        {table === null && schemas.length > 1 && (
          <form.AppField name="schema">
            {(field) => (
              <field.Field>
                <field.Label>Schema</field.Label>
                <Select
                  value={field.state.value}
                  onValueChange={(next) => next && field.handleChange(next)}
                >
                  <SelectTrigger id={field.name} data-mask className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent data-mask>
                    {schemas.map((entry) => (
                      <SelectItem key={entry} value={entry}>
                        {entry}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </field.Field>
            )}
          </form.AppField>
        )}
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
        {children}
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
        <form.Subscribe
          selector={(state) =>
            submittedName(dialect, state.values.name, table) !== table?.name
          }
        >
          {(changed) => (
            <Tooltip shortcut={shortcut}>
              <TooltipTrigger
                render={<Button type="submit" disabled={pending || !changed} />}
              >
                <LoadingContent loading={pending}>
                  {table ? 'Rename' : `Create ${noun}`}
                </LoadingContent>
              </TooltipTrigger>
              {shortcut && <TooltipContent />}
            </Tooltip>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}

export const TableDialog = <Table extends TableTarget>({
  children,
  description = 'The table is created with an id primary key.',
  error = null,
  isTaken,
  noun = 'table',
  onOpenChange,
  onSubmit,
  pending = false,
  request,
  schemas,
  shortcut,
}: {
  children?: ReactNode
  description?: ReactNode
  error?: Error | null
  isTaken: (schema: string, name: string) => boolean
  noun?: string
  onOpenChange: (open: boolean) => void
  onSubmit: (
    request: TableDialogRequest<Table>,
    schema: string,
    name: string
  ) => void
  pending?: boolean
  request: TableDialogRequest<Table> | null
  schemas: string[]
  shortcut?: ReactNode
}) => {
  const { shown, ...popup } = usePopupValue(request)

  return (
    <Dialog {...popup} onOpenChange={onOpenChange}>
      <DialogContent>
        {shown && (
          <TableForm
            key={shown.table ? `${shown.table.schema}.${shown.table.name}` : ''}
            description={description}
            error={error}
            isTaken={isTaken}
            noun={noun}
            pending={pending}
            request={shown}
            schemas={schemas}
            shortcut={shortcut}
            onSubmit={(schema, name) => onSubmit(shown, schema, name)}
          >
            {children}
          </TableForm>
        )}
      </DialogContent>
    </Dialog>
  )
}
