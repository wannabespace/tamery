import { NotFound } from '@tamery/shared/errors/http'
import { LinkKey } from '@tamery/shared/machine-link'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { LinkCommand } from './schemas'

export const LinkMachine = makeRpc('LinkMachine', {
  error: NotFound,
  payload: { id: Uuid7, publicKey: LinkKey },
  stream: true,
  success: LinkCommand,
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-link',
    limit: 30,
    window: '1 minute',
  })
