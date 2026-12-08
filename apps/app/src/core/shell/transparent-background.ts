import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { TRANSPARENT_BACKGROUND_KEY } from '../storage/keys'

export const transparentBackgroundValue = createWebStorageValue({
  defaultValue: true,
  key: TRANSPARENT_BACKGROUND_KEY,
  schema: z.boolean(),
  type: 'localStorage',
})
