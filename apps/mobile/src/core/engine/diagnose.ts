import { connectionParts } from '@tamery/connection/connection-parts'
import {
  diagnoseConnectionError,
  OFFLINE_DIAGNOSIS,
} from '@tamery/connection/diagnose'
import type { Diagnosis } from '@tamery/connection/diagnosis'
import { toQueryFailure } from '@tamery/connection/queries/executor'
import { Redacted } from 'effect'

import type { EngineFailure } from './engine'

export const diagnoseFailure = (
  failure: EngineFailure,
  connectionString: Redacted.Redacted<string> | null,
  { online = true }: { online?: boolean } = {}
): Diagnosis | null => {
  switch (failure._tag) {
    case 'NotOnPhone': {
      return { hint: failure.message, title: 'Not on this iPhone' }
    }
    case 'PrivateCertificateUnsupported': {
      return {
        hint: failure.message,
        title: 'This certificate is not supported on iPhone',
      }
    }
    case 'ProxyRefused': {
      return {
        hint: failure.message,
        title: 'Tamery Cloud refused this connection',
      }
    }
    case 'ProxyUnreachable': {
      return online ? null : OFFLINE_DIAGNOSIS
    }
    case 'MachineFailed': {
      return { hint: failure.message, title: 'The machine refused this' }
    }
    case 'MachineUnreachable': {
      return online
        ? { hint: failure.message, title: 'Can’t reach the machine' }
        : OFFLINE_DIAGNOSIS
    }
    default: {
      if (!connectionString) {
        return null
      }
      return diagnoseConnectionError({
        desktop: false,
        error: failure,
        message: toQueryFailure(failure).message,
        online,
        parts: connectionParts.parse(Redacted.value(connectionString)),
      })
    }
  }
}
