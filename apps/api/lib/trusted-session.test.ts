import { expect, test } from 'bun:test'

import { SSR_SESSION_HEADER } from '@tamery/shared/constants'

import { trustedSessionCaller } from './trusted-session'

const secrets = {
  proxy: 'proxy-secret-at-least-32-characters',
  ssr: 'ssr-secret-at-least-32-characters-ok',
}

test('the header alone is not a trusted session caller', () => {
  expect(trustedSessionCaller(new Headers(), secrets)).toBe(false)
  expect(
    trustedSessionCaller(
      new Headers({ [SSR_SESSION_HEADER]: 'present' }),
      secrets
    )
  ).toBe(false)
  expect(
    trustedSessionCaller(new Headers({ 'x-proxy-token': secrets.ssr }), secrets)
  ).toBe(false)
  expect(
    trustedSessionCaller(
      new Headers({ [SSR_SESSION_HEADER]: secrets.proxy }),
      secrets
    )
  ).toBe(false)
  expect(
    trustedSessionCaller(
      new Headers({ [SSR_SESSION_HEADER]: `${secrets.ssr}x` }),
      secrets
    )
  ).toBe(false)
})

test('a matching proxy or ssr secret is a trusted session caller', () => {
  expect(
    trustedSessionCaller(
      new Headers({ 'x-proxy-token': secrets.proxy }),
      secrets
    )
  ).toBe(true)
  expect(
    trustedSessionCaller(
      new Headers({ [SSR_SESSION_HEADER]: secrets.ssr }),
      secrets
    )
  ).toBe(true)
})
