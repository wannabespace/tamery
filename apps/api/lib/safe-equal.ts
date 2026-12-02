// oxlint-disable-next-line no-restricted-imports -- the length-checked wrapper every caller goes through
import { timingSafeEqual } from 'node:crypto'

import { Redacted } from 'effect'

export const safeEqual = (received: string, expected: string) => {
  const a = Buffer.from(received)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const isProxyRequest = (
  headers: Headers,
  proxySecret: Redacted.Redacted<string>
) => safeEqual(headers.get('x-proxy-token') ?? '', Redacted.value(proxySecret))
