import '@orpc/effect/extensions/effect'
import { expect, mock, test } from 'bun:test'
import process from 'node:process'

import { os } from '@orpc/server'

Object.assign(process.env, {
  DATABASE_URL: 'postgres://test@127.0.0.1:1/test',
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})
mock.module('@tamery/db', () => ({ db: {}, relations: {} }))
mock.module('~/modules/workspaces', () => ({
  EncryptionKeys: {},
  inEditableWorkspace: {},
  inMemberWorkspace: {},
  Workspaces: {},
}))
mock.module('~/runtime', () => ({ runtime: {} }))
const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  authMiddleware: passThrough,
  orpc: os,
  permissionsMiddleware: passThrough,
}))

const id = (n: number) => `0190a000-0000-7000-8000-00000000000${n}`
const [connectionMachines, queries] = await Promise.all([
  import('~/modules/machines/routers/connection-machines/create'),
  import('~/modules/queries/routers/queries/create'),
])
const procedures = {
  'connectionMachines.create': [
    connectionMachines.create,
    { connectionId: id(2), id: id(1), machineId: id(3) },
  ],
  'queries.create': [
    queries.create,
    { connectionResourceId: id(2), id: id(1), name: 'q', query: 'select 1' },
  ],
} as const

test.each(Object.entries(procedures))(
  '%s keeps the client clock out of updatedAt',
  async (_, [procedure, input]) => {
    const { inputSchemas } = procedure['~orpc']
    expect(inputSchemas).toHaveLength(1)
    const schema = inputSchemas?.[0]
    const validated = await schema?.['~standard'].validate({
      ...input,
      updatedAt: new Date(Date.UTC(2020, 0, 1)),
    })
    expect(validated).toHaveProperty('value.id', id(1))
    expect(validated).not.toHaveProperty('value.updatedAt')
  }
)
