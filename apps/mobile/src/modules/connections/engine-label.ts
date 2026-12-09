import {
  connectionTypeLabels,
  providers,
} from '@tamery/shared/enums/connection-type'
import type {
  Provider,
  ConnectionType,
} from '@tamery/shared/enums/connection-type'

export const getEngineLabel = (
  type: ConnectionType,
  provider: Provider | null
) => (provider ? providers[provider].label : connectionTypeLabels[type])
