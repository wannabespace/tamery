import { afterEach, expect, mock, spyOn, test } from 'bun:test'

let requestCookie = ''

mock.module('@tanstack/react-start/server', () => ({
  getRequest: () =>
    new Request('https://share.tamery.app/', {
      headers: requestCookie ? { cookie: requestCookie } : {},
    }),
}))

const { getSessionUser } = await import('./account.server')

const fetchSession = spyOn(globalThis, 'fetch').mockResolvedValue(
  Response.json({ user: { email: 'viewer@tamery.app' } })
)

afterEach(() => {
  fetchSession.mockClear()
})

test('a request without a session cookie never reaches the api', async () => {
  requestCookie = 'tamery.session_data=x; theme=dark'

  expect(await getSessionUser()).toBeNull()
  expect(fetchSession).not.toHaveBeenCalled()
})

test('a request with an empty session cookie never reaches the api', async () => {
  requestCookie = '__Secure-tamery.session_token='

  expect(await getSessionUser()).toBeNull()
  expect(fetchSession).not.toHaveBeenCalled()
})

test('a session cookie is forwarded to the api once', async () => {
  requestCookie = '__Secure-tamery.session_token=abc'

  expect(await getSessionUser()).toEqual({ email: 'viewer@tamery.app' })
  expect(fetchSession).toHaveBeenCalledTimes(1)
  expect(fetchSession.mock.calls[0]?.[1]).toEqual({
    headers: { cookie: requestCookie },
  })
})
