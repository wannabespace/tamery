import { aiKey } from '~/modules/billing/ai-key'
import { authMiddleware, orpc } from '~/orpc'

const VISIBLE_CHARS = 4

// WARN: Never return the keys themselves, only their last characters.
export const list = orpc.use(authMiddleware).handler(async ({ context }) => {
  const saved = await aiKey.list(context.user.id)
  return saved.map(({ enabled, key, provider }) => ({
    enabled,
    end: key.slice(-VISIBLE_CHARS),
    provider,
  }))
})
