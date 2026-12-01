import { Effect } from 'effect'
import { Hono } from 'hono'

import { Attachments } from '~/modules/chat'
import { runtime } from '~/runtime'

export const attachmentsRouter = new Hono().get('/:chatId/:file', async (c) => {
  const ref = {
    chatId: c.req.param('chatId'),
    id: c.req.param('file').split('.')[0] ?? '',
  }
  const file = await runtime.runPromise(
    Effect.andThen(Attachments, (attachments) =>
      attachments.isSigned(ref, c.req.query('expires'), c.req.query('sig'))
        ? attachments.linked(ref)
        : Effect.succeed(null)
    )
  )
  if (!file) {
    return c.notFound()
  }
  return c.body(file.bytes, 200, {
    // WARN(engine): Cloudflare caches by extension unless told not to, and would serve a file after its chat is deleted.
    'cache-control': 'no-store',
    // WARN(security): The type is client-declared, so a browser must never render it on the API's origin.
    'content-disposition': 'attachment',
    'content-type': file.type,
    'x-content-type-options': 'nosniff',
  })
})
