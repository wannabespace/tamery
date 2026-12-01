import type { z } from 'zod'

export const whenValid = {
  when: (payload: z.core.ParsePayload) => payload.issues.length === 0,
}
