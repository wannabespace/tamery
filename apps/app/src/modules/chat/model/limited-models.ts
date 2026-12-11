import { servesModel } from '@tamery/ai/models/settings'

import type { AiProvider } from '~/core/user/ai-providers'

export const getModelLimit = (
  writers: readonly AiProvider[],
  model: { provider: string },
  limitedIds: readonly string[]
) => {
  const runners = writers.filter((provider) => servesModel(provider, model))
  return runners.some(({ id }) => limitedIds.includes(id))
    ? { answeredBy: runners.find(({ id }) => !limitedIds.includes(id)) ?? null }
    : null
}
