import {
  MAX_COMPACT_PERCENT,
  MIN_COMPACT_PERCENT,
  parseCompactPercent,
} from '@tamery/ai/models/settings'
import { toError } from '@tamery/shared/utils'
import { FieldError } from '@tamery/ui/components/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@tamery/ui/components/input-group'
import { useRef, useState } from 'react'

export const CompactAtField = ({
  className,
  defaultValue,
  onCommit,
  placeholder,
}: {
  className?: string
  defaultValue: number | null
  onCommit: (value: number | null) => unknown
  placeholder: string
}) => {
  const [text, setText] = useState(String(defaultValue ?? ''))
  const [error, setError] = useState<string | null>(null)
  const committed = useRef(defaultValue)

  const commit = () => {
    const value = text.trim() ? parseCompactPercent(text) : null
    if (text.trim() && value === null) {
      setError('Type a whole number, for example 60.')
      return
    }
    if (
      value !== null &&
      (value < MIN_COMPACT_PERCENT || value > MAX_COMPACT_PERCENT)
    ) {
      setError(`Use ${MIN_COMPACT_PERCENT} to ${MAX_COMPACT_PERCENT}.`)
      return
    }
    setError(null)
    setText(String(value ?? ''))
    if (value !== committed.current) {
      const previous = committed.current
      committed.current = value
      void Promise.try(() => onCommit(value)).catch((error_: unknown) => {
        committed.current = previous
        setError(toError(error_).message)
      })
    }
  }

  return (
    <InputGroup size="sm" className={className}>
      <InputGroupInput
        aria-label="Compact at, percent of the model's window"
        aria-invalid={!!error || undefined}
        placeholder={placeholder}
        inputMode="numeric"
        spellCheck={false}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setError(null)
        }}
        onBlur={commit}
        onKeyDown={(event) =>
          event.key === 'Enter' && !event.nativeEvent.isComposing && commit()
        }
      />
      <InputGroupAddon align="inline-end">
        {error && <FieldError>{error}</FieldError>}
        <InputGroupText>%</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}
