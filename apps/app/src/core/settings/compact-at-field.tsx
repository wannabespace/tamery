import { MIN_COMPACT_AT, parseCompactAt } from '@tamery/ai/models/settings'
import { toError } from '@tamery/shared/utils'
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
  max,
  onCommit,
  placeholder,
}: {
  className?: string
  context?: number
  defaultValue: number | null
  max: number | undefined
  onCommit: (value: number | null) => unknown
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
    if (value !== null && max !== undefined && value > max) {
      setError(
        `Use at most ${formatTokens(max)} tokens, for example ${Math.floor(max / 1000)}k.`
      )
      return
    }
    setError(null)
    setText(value === null ? '' : formatTokens(value))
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
        aria-label="Compact at"
        aria-invalid={!!error || undefined}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        disabled={max === undefined}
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
          {!error && value !== null && formatTokens(value) !== text.trim() ? (
            <span data-mask>= {formatTokens(value)} tokens</span>
          ) : (
            'tokens'
          )}
        </InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}
