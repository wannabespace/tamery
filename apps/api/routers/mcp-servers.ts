import { Effect } from 'effect'
import { Hono } from 'hono'

import { auth } from '~/auth/auth'
import { McpServers } from '~/modules/mcp-servers'
import { runtime } from '~/runtime'

const page = (title: string, text: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:15px system-ui;display:grid;place-items:center;height:90vh;text-align:center"><div><h1 style="font-size:20px">${title}</h1><p>${text}</p></div></body>`

export const mcpServersRouter = new Hono().get('/callback', async (c) => {
  c.header('cache-control', 'no-store')
  c.header(
    'content-security-policy',
    "default-src 'none'; style-src 'unsafe-inline'"
  )
  c.header('referrer-policy', 'no-referrer')
  const state = c.req.query('state')
  const code = c.req.query('code')
  const session = await auth.api
    .getSession({ headers: c.req.raw.headers })
    .catch(() => null)
  if (!session) {
    return c.html(
      page(
        'Sign in to Tamery first',
        'Sign in to Tamery in this browser with the account that added the server, then try again from Settings → AI.'
      ),
      401
    )
  }
  const name =
    state && code
      ? await runtime.runPromise(
          Effect.andThen(McpServers, (mcpServers) =>
            mcpServers.finishSignIn(session.user.id, state, code)
          )
        )
      : null
  return name
    ? c.html(page('Signed in', 'You can close this tab and go back to Tamery.'))
    : c.html(
        page(
          'Sign-in failed',
          'Go back to Tamery and try again from Settings → AI, in this browser and with the account that added the server.'
        ),
        400
      )
})
