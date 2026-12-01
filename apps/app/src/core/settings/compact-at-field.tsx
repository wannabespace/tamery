import { MIN_COMPACT_AT } from '@tamery/ai/models/settings'
import { FieldError } from '@tamery/ui/components/field'
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from '@tamery/ui/components/number-field'
import { useRef, useState } from 'react'

const rangeError = (value: number | null, max: number | undefined) => {
  if (value === null) {
    return null
  }
  if (!Number.isInteger(value)) {
    return 'A whole number of tokens.'
  }
  if (value < MIN_COMPACT_AT) {
    return `At least ${MIN_COMPACT_AT.toLocaleString('en-US')} tokens.`
  }
  if (max !== undefined && value > max) {
    return `At most ${max.toLocaleString('en-US')} tokens.`
  }
  return null
}

export const CompactAtField = ({
  className,
  defaultValue,
  max,
  onCommit,
  placeholder,
}: {
  className?: string
  defaultValue: number | null
  max: number | undefined
  onCommit: (value: number | null) => void
  placeholder: string
}) => {
  const [draft, setDraft] = useState(defaultValue)
  const [error, setError] = useState<string | null>(null)
  const committed = useRef(defaultValue)
  const commit = (value: number | null) => {
    const next = rangeError(value, max)
    setError(next)
    if (!next && value !== committed.current) {
      committed.current = value
      onCommit(value)
    }
  }

  return (
    <NumberField
      size="sm"
      className={className}
      allowOutOfRange
      min={MIN_COMPACT_AT}
      max={max}
      step={10_000}
      defaultValue={defaultValue ?? undefined}
      onValueChange={setDraft}
      onValueCommitted={commit}
    >
      <NumberFieldGroup>
        <NumberFieldInput
          aria-label="Compact at"
          aria-invalid={!!error || undefined}
          placeholder={placeholder}
          onKeyDown={(event) =>
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing &&
            commit(draft)
          }
        />
        {error && <FieldError className="mr-2" errors={[{ message: error }]} />}
      </NumberFieldGroup>
    </NumberField>
  )
}
