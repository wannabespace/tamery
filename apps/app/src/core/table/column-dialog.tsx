import type { Dialect } from '@tamery/shared/enums/connection-type'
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
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@tamery/ui/components/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@tamery/ui/components/input-group'
import { Switch } from '@tamery/ui/components/switch'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import { useSelector } from '@tanstack/react-form'

import { OptionField } from '~/components/option-field'
import { getCapabilities } from '~/core/catalog/capabilities'
import { submittedName } from '~/core/catalog/engine-name'
import { useConnectionContext } from '~/core/connection/route'
import type { RenamedValue } from '~/core/queries/shared/inline-enum'
import type { CommentEdit } from '~/core/queries/tables/shape'

import { CommentField } from './column-comment-field'
import { ReferenceField } from './column-reference-field'
import { TypeField } from './column-type-field'
import type {
  EditableColumn,
  EditableTable,
  SubmittedColumn,
} from './submitted-column'
import { changed, getErrors, normalized } from './submitted-column'
import { useColumnType } from './use-column-type'
import type { ColumnReference, ReferenceTarget } from './use-reference-targets'

export interface ColumnDialogRequest<
  Table extends EditableTable = EditableTable,
  Column extends EditableColumn = EditableColumn,
> {
  column: Column | null
  table: Table
}

const lockedFields = (
  dialect: Dialect,
  column: EditableColumn | null,
  primaryKey: boolean,
  columnType: string
) => {
  const { columnTypes, flags } = getCapabilities(dialect)
  const neverNull = primaryKey || !!columnTypes.neverNullable?.test(columnType)
  const alterColumns = flags.includes('alterColumns')
  const renameColumns = flags.includes('renameColumns')
  const retypeKeyColumns = flags.includes('retypeKeyColumns')
  const stored = column !== null && column.state !== 'added'
  const name = stored && !renameColumns
  const type =
    stored && (!alterColumns || (!!column.primaryKey && !retypeKeyColumns))
  return {
    focusType: name && !type,
    name,
    neverNull,
    nameOnly: stored && renameColumns && !alterColumns,
    nullable: neverNull || (stored && !alterColumns),
    type,
  }
}

const editableComment = (
  dialect: Dialect,
  column: EditableColumn | null
): CommentEdit =>
  column?.comment !== undefined &&
  getCapabilities(dialect).flags.includes('comments')
    ? { kind: 'set', text: column.comment }
    : { kind: 'keep' }

interface ColumnDraft {
  comment: CommentEdit
  name: string
  nullable: boolean
  primaryKey: boolean
  reference: ReferenceTarget | null
}

const ColumnForm = ({
  onSubmit,
  pending,
  request,
}: {
  onSubmit: (
    column: SubmittedColumn,
    reference: ColumnReference | null,
    renamedValues: RenamedValue[]
  ) => void
  pending: boolean
  request: ColumnDialogRequest
}) => {
  const { column, table } = request
  const { dialect } = useConnectionContext()
  const columnType = useColumnType(dialect, column?.type ?? '')
  const {
    array,
    arrayType,
    element,
    enumValues,
    renamedValues,
    setArray,
    setElement,
  } = columnType
  const draft: ColumnDraft = {
    comment: editableComment(dialect, column),
    name: column?.name ?? '',
    nullable: column?.nullable ?? true,
    primaryKey: column?.primaryKey ?? false,
    reference: null,
  }
  const form = useAppForm({
    defaultValues: draft,
    onSubmit: () => {
      const refused = getErrors(request, next, enumValues, true)
      if (!refused.name && !refused.type && !refused.values) {
        onSubmit(next, reference, renamedValues)
      }
    },
  })
  const { comment, name, nullable, primaryKey, reference } = useSelector(
    form.store,
    (state) => state.values
  )
  const submitted = useSelector(
    form.store,
    (state) => state.submissionAttempts > 0
  )
  const locked = lockedFields(dialect, column, primaryKey, columnType.type)
  const next = normalized(column, {
    comment,
    name: submittedName(dialect, name, column),
    nullable: nullable && !locked.neverNull,
    primaryKey,
    type: columnType.type,
  })
  const errors = getErrors(request, next, enumValues, submitted)

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>{column ? 'Edit column' : 'Add column'}</DialogTitle>
        <DialogDescription data-mask>
          {column ? `${table.name}.${column.name}` : table.name}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <Field>
          <FieldLabel htmlFor="column-dialog-name">Name</FieldLabel>
          <InputGroup>
            <InputGroupInput
              id="column-dialog-name"
              value={name}
              onChange={(e) => form.setFieldValue('name', e.target.value)}
              aria-invalid={!!errors.name}
              autoFocus={!locked.name}
              disabled={locked.name}
              spellCheck={false}
              autoComplete="off"
              data-mask
            />
            <InputGroupAddon align="inline-end">
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </InputGroupAddon>
          </InputGroup>
        </Field>
        {locked.nameOnly && (
          <FieldDescription>
            This database can only rename a stored column.
          </FieldDescription>
        )}
        <TypeField
          autoFocus={locked.focusType}
          columnType={columnType}
          disabled={locked.type}
          error={errors.type}
          valuesError={errors.values}
        />
        <ReferenceField
          column={column}
          value={reference}
          onValueChange={(target) => {
            form.setFieldValue('reference', target)
            if (target && !element.trim()) {
              setElement(target.type)
            }
          }}
        />
        {comment.kind === 'set' && (
          <CommentField
            value={comment.text}
            onValueChange={(text) =>
              form.setFieldValue('comment', { kind: 'set', text })
            }
          />
        )}
        {column === null && table.state === 'added' && (
          <OptionField
            htmlFor="column-dialog-primary-key"
            title="Primary key"
            description="Identifies each row, so it never holds NULL."
          >
            <Switch
              id="column-dialog-primary-key"
              size="sm"
              checked={primaryKey}
              onCheckedChange={(checked) =>
                form.setFieldValue('primaryKey', checked)
              }
            />
          </OptionField>
        )}
        <OptionField
          htmlFor="column-dialog-nullable"
          title="Allow NULL"
          description="Rows may leave this column empty."
        >
          <Switch
            id="column-dialog-nullable"
            size="sm"
            checked={next.nullable}
            disabled={locked.nullable}
            onCheckedChange={(checked) =>
              form.setFieldValue('nullable', checked)
            }
          />
        </OptionField>
        {arrayType && (
          <OptionField
            htmlFor="column-dialog-array"
            title="Array"
            description="Each value is a list of the type above."
          >
            <Switch
              id="column-dialog-array"
              size="sm"
              checked={array}
              onCheckedChange={setArray}
            />
          </OptionField>
        )}
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button
          type="submit"
          disabled={pending || !changed(column, next, reference)}
        >
          <LoadingContent loading={pending}>
            {column ? 'Save' : 'Add column'}
          </LoadingContent>
        </Button>
      </DialogFooter>
    </Form>
  )
}

export const ColumnDialog = <
  Table extends EditableTable,
  Column extends EditableColumn,
>({
  onOpenChange,
  onSubmit,
  pending = false,
  request,
}: {
  onOpenChange: (open: boolean) => void
  onSubmit: (
    request: ColumnDialogRequest<Table, Column>,
    column: SubmittedColumn,
    reference: ColumnReference | null,
    renamedValues: RenamedValue[]
  ) => void
  pending?: boolean
  request: ColumnDialogRequest<Table, Column> | null
}) => {
  const { shown, ...popup } = usePopupValue(request)

  return (
    <Dialog {...popup} onOpenChange={onOpenChange}>
      <DialogContent>
        {shown && (
          <ColumnForm
            key={`${shown.table.name}:${shown.column?.id ?? ''}`}
            pending={pending}
            request={shown}
            onSubmit={(column, reference, renamedValues) =>
              onSubmit(shown, column, reference, renamedValues)
            }
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
