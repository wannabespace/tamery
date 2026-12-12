import { HugeiconsIcon } from '@hugeicons/react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'
import { useSelector } from '@tanstack/react-form'

import type { RunsOn } from '~/core/runtime/machine/pairing'
import { connectPickedMachine } from '~/modules/machine/connect-machine'
import { useRunsOnOptions } from '~/modules/machine/runs-on-options'

import type { ConnectionForm } from '../connection-form'
import { isFormReachableFromWeb } from '../connection-form'

export const RunsOnField = ({
  connectionId,
  form,
}: {
  connectionId: string | null
  form: ConnectionForm
}) => {
  const runsOn = useSelector(form.store, ({ values }) => values.runsOn)
  const items = useRunsOnOptions(
    runsOn,
    useSelector(form.store, ({ values }) => isFormReachableFromWeb(values)),
    connectionId
  )
  if (items.length === 0) {
    return null
  }

  return (
    <form.AppField name="runsOn">
      {(field) => (
        <field.Field orientation="row">
          <field.Label>Runs on</field.Label>
          <Select<RunsOn>
            disabled={items.length === 1}
            items={items}
            value={runsOn}
            onValueChange={(next) => {
              if (next === null) {
                return
              }
              field.handleChange(next)
              void connectPickedMachine(next)
            }}
          >
            <SelectTrigger
              id={field.name}
              aria-labelledby={`${field.name}-label`}
              variant="flat"
            >
              <SelectValue>
                {(value: string | null) => {
                  const item = items.find((option) => option.value === value)
                  return (
                    item && (
                      <>
                        <HugeiconsIcon icon={item.icon} strokeWidth={2} />
                        <span data-mask>{item.label}</span>
                        <span className="text-muted-foreground truncate">
                          {item.description}
                        </span>
                      </>
                    )
                  )
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {items.map(({ description, icon, label, value }) => (
                <SelectItem key={value} value={value}>
                  <HugeiconsIcon icon={icon} strokeWidth={2} />
                  <span className="flex flex-col">
                    <span data-mask>{label}</span>
                    <span className="text-muted-foreground text-xs">
                      {description}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </field.Field>
      )}
    </form.AppField>
  )
}
