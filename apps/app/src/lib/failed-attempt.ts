import { ORPCError } from '@orpc/client'

const attempts = new WeakMap<Error, { id: string; online: boolean }>()

// WARN(contract): Call as each attempt fails: the first call records the network it failed on.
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
