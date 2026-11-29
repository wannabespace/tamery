import { Layer } from 'effect'

import { Sessions } from './sessions'
import { Users } from './users'

export { Sessions } from './sessions'
export { Users } from './users'

export const accountLayer = Layer.mergeAll(Sessions.layer, Users.layer)
