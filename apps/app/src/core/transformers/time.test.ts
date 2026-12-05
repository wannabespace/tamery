import { describe, expect, it } from 'bun:test'

import type { Column } from '~/core/table/cell/utils'

import { createTimeTransformer } from './time.ts'

describe('createTimeTransformer', () => {
  const column: Column = {
    id: 'start_at',
    isNullable: true,
    type: 'time',
    uiType: 'time',
  }
  const t = createTimeTransformer(column)

  describe('fromConnection → toRaw', () => {
    it('matches the UI string', () => {
      expect(t.fromConnection(' 23:59:59 ').toRaw()).toBe('23:59:59')
      expect(t.fromConnection(null).toRaw()).toBe('')
    })

    it('handles Date objects', () => {
      const date = new Date('2023-01-01T12:00:00.000Z')
      expect(t.fromConnection(date).toRaw()).toBe('12:00:00')
    })

    it('handles ISO strings', () => {
      const iso = '2023-01-01T12:00:00.000Z'
      expect(t.fromConnection(iso).toRaw()).toBe('12:00:00')
    })

    it('formats offset and fractional times in UTC', () => {
      expect(t.fromConnection('2023-01-01T12:00:00.5+05:30').toRaw()).toBe(
        '06:30:00.5'
      )
      expect(t.fromConnection(Date.UTC(2023, 0, 1, 1, 2, 3, 40)).toRaw()).toBe(
        '01:02:03.04'
      )
    })
  })

  describe('fromConnection → toUI', () => {
    it('keeps null as text, unlike toRaw', () => {
      expect(t.fromConnection(null).toUI()).toBe('null')
    })

    it('keeps an invalid date as trimmed text', () => {
      expect(t.fromConnection(' 25:00 ').toUI()).toBe('25:00')
    })
  })

  describe('toDisplay', () => {
    it('formats a valid date in UTC', () => {
      expect(t.toDisplay(new Date('2023-01-01T12:00:00.123Z'), 100)).toBe(
        '12:00:00.123'
      )
    })

    it('falls back to the display value for invalid input', () => {
      expect(t.toDisplay('not a time', 100)).toBe('not a time')
    })
  })

  describe('toConnection.fromRaw', () => {
    it('returns the trimmed string', () => {
      expect(t.toConnection.fromRaw(' 9:15 ')).toBe('9:15')
    })

    it('converts an empty string to null for nullable columns', () => {
      expect(t.toConnection.fromRaw('')).toBeNull()
    })
  })
})
