import {
  MAX_COMPACT_AT,
  MIN_COMPACT_AT,
  parseCompactAt,
} from '@tamery/ai/models/list'
import { FieldError } from '@tamery/ui/components/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@tamery/ui/components/input-group'
import { useRef, useState } from 'react'

const formatTokens = (tokens: number) => tokens.toLocaleString('en-US')

export const CompactAtField = ({
  className,
  context,
  defaultValue,
  max = MAX_COMPACT_AT,
  onCommit,
  placeholder,
}: {
  className?: string
  context?: number
  defaultValue: number | null
  max?: number
  onCommit: (value: number | null) => void
  placeholder: string
}) => {
  const [text, setText] = useState(
    defaultValue === null ? '' : formatTokens(defaultValue)
  )
  const [error, setError] = useState<string | null>(null)
  const committed = useRef(defaultValue)
  const empty = !text.trim()
  const value = empty ? null : parseCompactAt(text, context)

  const commit = () => {
    if (!empty && value === null) {
      setError(
        text.includes('%') && !context
          ? 'Percentages need a model. Type tokens instead, for example 60k.'
          : 'Type a number of tokens, for example 60k.'
      )
      return
    }
    if (value !== null && value < MIN_COMPACT_AT) {
      setError(
        `Use at least ${formatTokens(MIN_COMPACT_AT)} tokens, for example 60k.`
      )
      return
    }
    if (value !== null && value > max) {
      setError(
        `Use at most ${formatTokens(max)} tokens, for example ${Math.floor(max / 1000)}k.`
      )
      return
    }
    setError(null)
    setText(value === null ? '' : formatTokens(value))
    if (value !== committed.current) {
      committed.current = value
      onCommit(value)
    }
  }

  return (
    <InputGroup size="sm" className={className}>
      <InputGroupInput
        aria-label="Compact at"
        aria-invalid={!!error || undefined}
        placeholder={placeholder}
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
        <InputGroupText>
          {!error && value !== null && formatTokens(value) !== text.trim()
            ? `= ${formatTokens(value)} tokens`
            : 'tokens'}
        </InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}
