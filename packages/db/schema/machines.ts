import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import * as d from 'drizzle-orm/pg-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/zod'
import { z } from 'zod'

import { baseTable } from '../base-table'
import { users } from './auth'
import { connections } from './connections'

export const machines = d.snakeCase.table(
  'machines',
  {
    ...baseTable,
    name: d.text().notNull(),
    seenAt: d.timestamp({ withTimezone: true }).defaultNow().notNull(),
    urls: d.text().array().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.index().on(t.userId)]
)

export const machinesSelectSchema = createSelectSchema(machines)

// WARN(security): Per user, so a teammate's choice never routes through another member's machine; the desktop app must learn about `TAMERY_CLOUD` rows.
export const connectionMachines = d.snakeCase.table(
  'connection_machines',
  {
    ...baseTable,
    connectionId: d
      .uuid()
      .references(() => connections.id, { onDelete: 'cascade' })
      .notNull(),
    machineId: d.uuid().$type<MachineId | typeof TAMERY_CLOUD>().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.unique().on(t.userId, t.connectionId), d.index().on(t.connectionId)]
)

const connectionMachinesColumns = {
  machineId: () =>
    z.union([z.literal(TAMERY_CLOUD), z.uuid().pipe(machineIdSchema)]),
}

export const connectionMachinesSelectSchema = createSelectSchema(
  connectionMachines,
  connectionMachinesColumns
)
export const connectionMachinesInsertSchema = createInsertSchema(
  connectionMachines,
  connectionMachinesColumns
)
