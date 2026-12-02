import * as queries from './routers/queries'
import { QueriesRpcs } from './rpcs'

export const queriesHandlers = QueriesRpcs.toLayer({
  'queries.create': queries.create,
  'queries.events': queries.events,
  'queries.remove': queries.remove,
  'queries.sync': queries.sync,
  'queries.update': queries.update,
})
