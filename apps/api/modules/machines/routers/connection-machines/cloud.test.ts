import { beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Effect, Layer, ManagedRuntime, Schema } from 'effect'

import type { Publisher as Events } from '~/platform/publisher'
import type { CurrentSession as Session } from '~/rpc/context'

import type { ConnectionMachines as ConnectionMachinesService } from '../../connection-machines'

Object.assign(process.env, {
  DATABASE_URL: 'postgres://test@127.0.0.1:1/test',
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})

let stored: unknown[] = []
const canRunOn = mock((_userId: string, _machineId: MachineId) =>
  Promise.resolve(true)
)
const returning = (values: object) => () =>
  Effect.succeed([{ createdAt: new Date(), updatedAt: new Date(), ...values }])

const query = {
  insert: () => ({
    values: (values: { machineId: unknown }) => {
      stored.push(values.machineId)
      return {
        onConflictDoUpdate: () => ({ returning: returning(values) }),
      }
    },
  }),
  select: () => ({
    from: () => ({ where: () => Effect.succeed([{ id: 'connection' }]) }),
  }),
  update: () => ({
    set: (values: { machineId: unknown }) => {
      stored.push(values.machineId)
      return { where: () => ({ returning: returning(values) }) }
    },
  }),
}
mock.module('~/modules/workspaces', () => ({
  inMemberWorkspace: () => () => null,
}))

const { ConnectionMachines } = await import('../../connection-machines')
const { Machines } = await import('../../machines')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
const { CurrentSession } = await import('~/rpc/context')
const { ConnectionMachinesUpdatePayload } = await import('../../rpcs')
const { create } = await import('./create')
const { update } = await import('./update')

const runtime = ManagedRuntime.make(
  ConnectionMachines.layer.pipe(
    Layer.merge(
      Layer.succeed(Publisher, (() => ({ publish: () => null })) as never)
    ),
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Db, {
          ...query,
          transaction: (run: () => unknown) => run(),
        } as never),
        Layer.succeed(Machines, {
          canRunOn: (userId: string, machineId: MachineId) =>
            Effect.promise(() => canRunOn(userId, machineId)),
        } as never)
      )
    )
  )
)

const id = (n: number) => `0190a000-0000-7000-8000-00000000000${n}`
const run = <A, E>(
  effect: Effect.Effect<A, E, ConnectionMachinesService | Session | Events>
) =>
  runtime.runPromise(
    effect.pipe(
      Effect.provideService(CurrentSession, { user: { id: id(9) } } as never)
    )
  )

beforeEach(() => {
  stored = []
  canRunOn.mockClear()
})

test('Tamery Cloud is stored as TAMERY_CLOUD, never checked as a machine', async () => {
  await run(create({ connectionId: id(2), id: id(1), machineId: TAMERY_CLOUD }))
  await run(update({ id: id(1), machineId: TAMERY_CLOUD }))

  expect(stored).toEqual([TAMERY_CLOUD, TAMERY_CLOUD])
  expect(canRunOn).not.toHaveBeenCalled()
})

test('no machine is refused', async () => {
  const input = { id: id(1), machineId: null }
  await expect(
    run(
      Schema.decodeUnknownEffect(ConnectionMachinesUpdatePayload)(input).pipe(
        Effect.flatMap(update)
      )
    )
  ).rejects.toThrow()
  expect(stored).toEqual([])
})

test('a machine is checked and stored as itself', async () => {
  const machineId = machineIdSchema.parse(id(3))
  await run(update({ id: id(1), machineId }))

  expect(stored).toEqual([id(3)])
  expect(canRunOn).toHaveBeenCalledWith(id(9), id(3))
})
