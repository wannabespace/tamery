import { chatModelsFor, chatModelVariations } from '@tamery/ai/models'

import { aiPermissionsMiddleware, orpc } from '~/orpc'

export const models = orpc
  .use(aiPermissionsMiddleware)
  .handler(({ context }) => ({
    models: chatModelsFor(context.aiProviders ?? []).map((model) => ({
      ...chatModelVariations(model.id),
      cheap: 'cheap' in model,
      id: model.id,
      name: model.name,
      provider: model.provider,
    })),
  }))
