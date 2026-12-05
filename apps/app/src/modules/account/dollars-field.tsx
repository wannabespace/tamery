import { CREDIT_TOP_UP } from '@tamery/shared/billing/credits'
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from '@tamery/ui/components/number-field'
import { useState } from 'react'

export const DollarsField = ({
  id,
  max = CREDIT_TOP_UP.max,
  min,
  onCommit,
  value,
}: {
  id: string
  max?: number
  min: number
  onCommit: (value: number) => void
  value: number
}) => {
  const [cleared, setCleared] = useState(0)
  return (
    <NumberField
      key={`${value}:${cleared}`}
      id={id}
      size="sm"
      className="w-24"
      defaultValue={value}
      min={min}
      max={max}
      step={1}
      format={{ currency: 'USD', maximumFractionDigits: 0, style: 'currency' }}
      onValueCommitted={(next) =>
        next === null ? setCleared((count) => count + 1) : onCommit(next)
      }
    >
      <NumberFieldGroup>
        <NumberFieldInput />
      </NumberFieldGroup>
    </NumberField>
  )
}
