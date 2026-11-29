import { Layer, ManagedRuntime } from 'effect'

import { QueryTransport } from '~/core/runtime/dialects/transport'
import { RunnerRuns } from '~/modules/runner/lib/runs'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(QueryTransport.layer, RunnerRuns.layer)
)
