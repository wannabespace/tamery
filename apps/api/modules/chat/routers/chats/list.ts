import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  const db = yield* Db
  return yield* db.use((query) =>
    query.query.chats.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      where: {
        userId: context.user.id,
      },
      with: {
        messages: {
          orderBy: { createdAt: 'desc' },
          with: {
            parts: {
              orderBy: { order: 'asc' },
            },
          },
        },
      },
    })
  )
})
