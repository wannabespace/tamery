import { Button } from '@tamery/ui/components/button'
import { DialogClose, DialogFooter } from '@tamery/ui/components/dialog'
import { Field, FieldGroup, FieldLabel } from '@tamery/ui/components/field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

import type { CopyEnd } from './copy-end-label'
import { CopyEndLabel } from './copy-end-label'
import type { TableSelection } from './tables-field'
import { TablesField } from './tables-field'
import { TargetSelect } from './target-select'

export interface CopyDraft {
  selection: TableSelection
  target: CopyEnd | null
}

const getBlocker = ({ selection, target }: CopyDraft) => {
  if (!target) {
    return 'Choose a database to copy to.'
  }
  if (selection.kind === 'tables' && selection.tables.size === 0) {
    return 'Choose what to copy.'
  }
  return null
}

export const CopyForm = ({
  draft,
  onSubmit,
  source,
}: {
  draft: CopyDraft
  onSubmit: (draft: CopyDraft & { target: CopyEnd }) => void
  source: CopyEnd
}) => {
  const form = useAppForm({
    defaultValues: draft,
    onSubmit: ({ value: { selection, target } }) => {
      if (target && !getBlocker({ selection, target })) {
        onSubmit({ selection, target })
      }
    },
  })

  return (
    <Form form={form}>
      <FieldGroup size="sm">
        <Field>
          <FieldLabel>To</FieldLabel>
          <form.Field name="target">
            {(field) => (
              <TargetSelect
                source={source}
                target={field.state.value}
                onTargetChange={field.handleChange}
              />
            )}
          </form.Field>
        </Field>
        <Field>
          <FieldLabel>Copy</FieldLabel>
          <form.Field name="selection">
            {(field) => (
              <TablesField
                resource={source.resource}
                selection={field.state.value}
                onSelectionChange={field.handleChange}
              />
            )}
          </form.Field>
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <form.Subscribe selector={(state) => state.values}>
          {(values) => (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={!!getBlocker(values)}
                    focusableWhenDisabled
                  />
                }
              >
                Copy and replace
              </TooltipTrigger>
              <TooltipContent>
                {getBlocker(values) ?? (
                  <span>
                    Replaces what it copies in{' '}
                    {values.target && <CopyEndLabel {...values.target} />}. If
                    anything fails, nothing changes.
                  </span>
                )}
              </TooltipContent>
            </Tooltip>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}
