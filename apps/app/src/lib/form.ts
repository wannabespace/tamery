import type { z } from 'zod'

// WARN: Form refinements run only on an otherwise valid draft, so a field shows one problem at a time and a refinement never sees a half-checked draft.
export const whenValid = {
  when: (payload: z.core.ParsePayload) => payload.issues.length === 0,
}
