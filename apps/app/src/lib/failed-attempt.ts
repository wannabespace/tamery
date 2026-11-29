import { ORPCError } from '@orpc/client'

const attempts = new WeakMap<Error, { id: string; online: boolean }>()

// oxlint-disable-next-line tamery/no-comments
// Call as each attempt fails, so later reads keep the network it failed on.
export const failedAttempt = (error: Error) => {
  const known = attempts.get(error)
  if (known) {
    return known
  }
  const attempt = {
    id: crypto.randomUUID(),
    online: navigator.onLine || error instanceof ORPCError,
  }
  attempts.set(error, attempt)
  return attempt
}
