import { Layer } from 'effect'

import { Engine } from './engine'
import { resetOnForeground } from './lifecycle'
import type { ProxyOptions } from './proxy-live'
import { proxyLayer } from './proxy-live'

export { diagnoseFailure } from './diagnose'
export { Engine } from './engine'
export type { EngineFailure, EngineQuery, EngineTarget } from './engine'
export {
  NotOnPhone,
  PrivateCertificateUnsupported,
  ProxyRefused,
  ProxyUnreachable,
} from './errors'
export { PHONE_MAX_ROWS } from './limits'

export const EngineLive = (proxy: ProxyOptions) =>
  Layer.provideMerge(resetOnForeground, Engine.layer).pipe(
    Layer.provide(proxyLayer(proxy))
  )
