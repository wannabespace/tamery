import { Layer } from 'effect'

import { ShareAccess } from './access'
import { Shares } from './shares'

export { ShareAccess } from './access'
export { sharesErrors } from './errors'
export { Shares } from './shares'

export const sharesLayer = Layer.mergeAll(Shares.layer, ShareAccess.layer)
