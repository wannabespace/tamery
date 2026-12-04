import { expect, test } from 'bun:test'

import { isDesktopOutdated } from './context'

const desktop = (version: string) =>
  new Headers({ 'x-app-version': version, 'x-desktop': 'true' })

test('a 0.x desktop below the minimum minor is out of date', () => {
  expect(isDesktopOutdated(desktop('0.94.2'), 95)).toBe(true)
  expect(isDesktopOutdated(desktop('0.95.0'), 95)).toBe(false)
})

test('a 1.x desktop is never out of date by the 0.x minimum', () => {
  expect(isDesktopOutdated(desktop('1.0.0'), 95)).toBe(false)
  expect(isDesktopOutdated(desktop('1.1.0'), 95)).toBe(false)
})

test('only the desktop app is checked', () => {
  expect(isDesktopOutdated(new Headers({ 'x-app-version': '0.1.0' }), 95)).toBe(
    false
  )
})
