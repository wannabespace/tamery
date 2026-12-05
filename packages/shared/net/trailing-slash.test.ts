import { expect, test } from 'bun:test'

import { getTrailingSlashRedirect } from './trailing-slash'

const redirect = (url: string) =>
  getTrailingSlashRedirect(new Request(url))?.headers.get('Location') ?? null

test('drops the trailing slash and keeps the query', () => {
  expect(redirect('https://tamery.app/docs/x/?a=1')).toBe('/docs/x?a=1')
  expect(redirect('https://tamery.app/docs/x')).toBeNull()
  expect(redirect('https://tamery.app/')).toBeNull()
})

test('always redirects to a path on the same site', () => {
  expect(redirect('https://tamery.app//example.com/')).toBe('/example.com')
  expect(redirect('https://tamery.app/\\example.com/')).toBe('/example.com')
  expect(redirect('https://tamery.app//')).toBe('/')
  expect(redirect('https://tamery.app/%2f%5cexample.com/')).toBe(
    '/%2f%5cexample.com'
  )
  expect(redirect('https://tamery.app//example.com/?next=//example.com')).toBe(
    '/example.com?next=//example.com'
  )
})
