import { Layer, ManagedRuntime } from 'effect'

import { ApiClient } from './api'
import { ProxyClient } from './proxy'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(ApiClient.layer, ProxyClient.layer)
)

import.meta.hot?.dispose(() => runtime.dispose())
