// oxlint-disable-next-line no-restricted-imports -- the length-checked wrapper every caller goes through
import { timingSafeEqual } from 'node:crypto'

export const safeEqual = (received: string, expected: string) => {
  const a = Buffer.from(received)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
