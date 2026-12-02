import { expect, test } from 'bun:test'

import { Schema } from 'effect'

import { ApiRpcs } from '~/rpcs'

const id = (n: number) => `0190a000-0000-7000-8000-00000000000${n}`
const payloads = {
  'connectionMachines.create': {
    connectionId: id(2),
    id: id(1),
    machineId: id(3),
  },
  'connections.create': {
    connectionString: 'postgres://host',
    id: id(1),
    isPasswordExists: false,
    name: 'db',
    syncType: 'cloud',
    type: 'postgres',
  },
  'connections.update': { id: id(1), name: 'db' },
  'connectionsResources.create': {
    connectionId: id(2),
    id: id(1),
    name: null,
  },
  'queries.create': {
    connectionResourceId: id(2),
    id: id(1),
    name: 'q',
    query: 'select 1',
  },
  'schemaNotes.create': {
    connectionResourceId: id(2),
    id: id(1),
    note: 'n',
  },
}

test.each(Object.entries(payloads))(
  '%s keeps the client clock out of updatedAt',
  (tag, payload) => {
    const rpc = ApiRpcs.requests.get(tag)
    expect(rpc).toBeDefined()
    const decoded = Schema.decodeUnknownSync(
      Schema.toCodecJson(rpc?.payloadSchema ?? Schema.Never)
    )({ ...payload, updatedAt: '2020-01-01T00:00:00.000Z' })
    expect(decoded).toHaveProperty('id', id(1))
    expect(decoded).not.toHaveProperty('updatedAt')
  }
)
