import { Effect, Predicate } from 'effect'

import { getCollections } from '../collections'
import {
  AVAILABILITY_LABELS,
  getAvailability,
} from '../connection/availability'
import type { Connection } from '../connection/sync'
import { REFUSALS } from '../engine/errors'
import { getRunsOnMachine } from '../machine/runs-on'

export const getUnreachableMessage = (connection: Connection) => {
  const availability = getAvailability(
    connection,
    getCollections().connectionStringsCollection.get(connection.id) ?? null,
    getRunsOnMachine(connection.id)
  )
  switch (availability.status) {
    case 'ready':
    case 'resolving': {
      return null
    }
    case 'unsupported': {
      return REFUSALS[availability.reason]
    }
    default: {
      return AVAILABILITY_LABELS[availability.status].detail
    }
  }
}

export const getUnreachableReason = (input: unknown) =>
  Effect.sync(() => {
    const connectionId = Predicate.hasProperty(input, 'connectionId')
      ? input.connectionId
      : null
    const connection =
      typeof connectionId === 'string'
        ? getCollections().connectionsCollection.get(connectionId)
        : undefined
    const message = connection && getUnreachableMessage(connection)
    return connection && message
      ? `Open "${connection.name}" on this iPhone first. ${message}`
      : null
  })
