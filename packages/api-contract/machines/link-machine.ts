import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { LinkCommand, LinkKey } from './schemas'

export const LinkMachine = makeRpc('LinkMachine', {
  error: NotFound,
  payload: { id: Uuid7, publicKey: LinkKey },
  stream: true,
  success: LinkCommand,
}).middleware(Auth)
