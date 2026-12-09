import { Schema } from 'effect'

import { ProxyUnreachable } from './errors'

const attempts = new WeakMap<Error, { id: string; online: boolean }>()

// WARN(contract): Call as each attempt fails: the first call records the network it failed on.
export const failedAttempt = (error: Error) => {
  const known = attempts.get(error)
  if (known) {
    return known
  }
  const attempt = {
    id: crypto.randomUUID(),
    online:
      navigator.onLine ||
      (Schema.isSchema(error.constructor) &&
        !(error instanceof ProxyUnreachable)),
  }
  attempts.set(error, attempt)
  return attempt
}
