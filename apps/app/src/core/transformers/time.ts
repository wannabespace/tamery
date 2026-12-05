import { TZDate } from '@date-fns/tz'
import { format, isValid } from 'date-fns'

import type { Column } from '~/core/table/cell/utils'
import type { ValueTransformer } from '~/core/transformers/value-transformer'
import { getDisplayValue } from '~/core/transformers/value-transformer'

const getTimeFormatPattern = (value: Date) => {
  const ms = value.getMilliseconds()

  if (ms === 0) {
    return 'HH:mm:ss'
  }
  if (ms % 100 === 0) {
    return 'HH:mm:ss.S'
  }
  if (ms % 10 === 0) {
    return 'HH:mm:ss.SS'
  }

  return 'HH:mm:ss.SSS'
}

const formatTime = (value: unknown) => {
  const date =
    typeof value === 'string' || typeof value === 'number'
      ? new Date(value)
      : value

  return date instanceof Date && isValid(date)
    ? format(new TZDate(date, 'UTC'), getTimeFormatPattern(date))
    : null
}

export const createTimeTransformer = (
  column: Column
): ValueTransformer<string> => ({
  fromConnection: (value) => ({
    toRaw: () =>
      value === null ? '' : (formatTime(value) ?? String(value).trim()),
    toUI: () => formatTime(value) ?? String(value).trim(),
  }),
  toConnection: {
    fromRaw: (value) => {
      if (value === '' && column.isNullable) {
        return null
      }

      return value.trim()
    },
    fromUI: (value) => {
      if (value === '' && column.isNullable) {
        return null
      }

      return value
    },
  },
  toDisplay: (value, size) => formatTime(value) ?? getDisplayValue(value, size),
})
