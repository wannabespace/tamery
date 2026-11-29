import { Layer, ManagedRuntime } from 'effect'

import { QueryTransport } from '~/core/runtime/dialects/transport'

export const runtime = ManagedRuntime.make(Layer.mergeAll(QueryTransport.layer))
