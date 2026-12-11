#!/usr/bin/env bun
import process from 'node:process'

import { log } from '@clack/prompts'
import { PORTS } from '@tamery/shared/net/ports'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { objectEntries, toError } from '@tamery/shared/utils'
import type { ArgsDef, CommandContext } from 'citty'
import { defineCommand, runCommand } from 'citty'
import { Cause, Effect, Exit } from 'effect'

import { Analytics } from './analytics'
import { approve } from './commands/approve'
import {
  createConnection,
  deleteConnection,
  listConnections,
  SYNC_OPTIONS,
  updateConnection,
} from './commands/connection'
import { login } from './commands/login'
import { logout } from './commands/logout'
import { machine } from './commands/machine'
import { FORMATS, query } from './commands/query'
import { teammates } from './commands/teammates'
import { update } from './commands/update'
import { whoami } from './commands/whoami'
import { env } from './env'
import { findCommand, printHelp } from './help'
import { pairings } from './machine/pairings'
import { paint } from './paint'
import type { CliServices } from './runtime'
import { runtime } from './runtime'

const exit = async (code: number) => {
  await runtime.dispose()
  process.exit(code)
}

const reportingErrors =
  <T extends ArgsDef>(
    run: (
      context: CommandContext<T>
    ) => Effect.Effect<unknown, unknown, CliServices>
  ) =>
  async (context: CommandContext<T>) => {
    const failed = await runtime.runPromise(
      Effect.gen(function* reportErrors() {
        const done = yield* Effect.exit(Effect.suspend(() => run(context)))
        const analytics = yield* Analytics
        yield* analytics.shutdown
        if (Exit.isFailure(done)) {
          log.error(redactSecrets(toError(Cause.squash(done.cause)).message))
        }
        return Exit.isFailure(done)
      })
    )
    if (failed) {
      await exit(1)
    }
  }

/** WARN(engine): A tested connection's driver pool would keep the process alive forever. */
const exitingWhenDone =
  <T extends ArgsDef>(
    run: (
      context: CommandContext<T>
    ) => Effect.Effect<unknown, unknown, CliServices>
  ) =>
  async (context: CommandContext<T>) => {
    await reportingErrors(run)(context)
    await exit(0)
  }

const machineArgs = {
  port: {
    default: String(PORTS.MACHINE),
    description: 'Port on 127.0.0.1',
    type: 'string',
    valueHint: 'port',
  },
  'public-url': {
    description:
      'Optional: the HTTPS URL a tunnel on this computer serves the machine at, to reach it directly instead of through Tamery',
    type: 'string',
    valueHint: 'url',
  },
} satisfies ArgsDef

// WARN(engine): citty also runs a parent's `run` after each subcommand's, so plain `tamery machine` is the hidden default `start`.
const machineCommand = defineCommand({
  args: machineArgs,
  default: 'start',
  meta: {
    description: 'Let the web app run your connections on this computer',
    name: 'tamery machine',
  },
  subCommands: {
    approve: defineCommand({
      meta: {
        description:
          'Allow a browser waiting to connect, when the machine has no terminal',
        name: 'tamery machine approve',
      },
      run: reportingErrors(() => approve),
    }),
    start: defineCommand({
      args: machineArgs,
      meta: { hidden: true, name: 'tamery machine' },
      run: exitingWhenDone(({ args }) =>
        machine({ port: args.port, publicUrl: args['public-url'] })
      ),
    }),
    teammates: defineCommand({
      args: {
        allow: {
          description: 'Let back the teammate with this id',
          type: 'string',
          valueHint: 'id',
        },
        remove: {
          description: 'Remove the teammate with this id',
          type: 'string',
          valueHint: 'id',
        },
      },
      meta: {
        description:
          'Remove, or let back, the teammates who run queries through this computer',
        name: 'tamery machine teammates',
      },
      run: reportingErrors(({ args }) =>
        teammates({ allow: args.allow ?? null, remove: args.remove ?? null })
      ),
    }),
    'unpair-all': defineCommand({
      meta: {
        description: 'Disconnect every browser',
        name: 'tamery machine unpair-all',
      },
      run: reportingErrors(() =>
        Effect.gen(function* unpairAll() {
          pairings.reset()
          const analytics = yield* Analytics
          yield* analytics.capture('machine_unpaired_all', {})
          log.success(
            `Every browser is unpaired. Pair again with ${paint.accent('tamery machine')}.`
          )
        })
      ),
    }),
  },
})

const connectionArg = {
  connection: {
    description: 'Its id or name',
    required: true,
    type: 'positional',
  },
} satisfies ArgsDef

const nameArgs = {
  label: {
    description: 'The label it is grouped under, such as prod',
    type: 'string',
    valueHint: 'label',
  },
  name: { description: 'Its name', type: 'string', valueHint: 'name' },
} satisfies ArgsDef

const connectionCommand = defineCommand({
  default: 'help',
  meta: {
    description: 'List, create, update and delete your connections',
    name: 'tamery connection',
  },
  subCommands: {
    help: defineCommand({
      meta: { hidden: true, name: 'tamery connection' },
      run: () => printHelp(connectionCommand),
    }),
    create: defineCommand({
      args: {
        ...nameArgs,
        sync: {
          default: 'full' as const,
          description:
            'What syncs to your other devices: the whole string, all but the password, or only the name',
          options: objectEntries(SYNC_OPTIONS).map(([option]) => option),
          type: 'enum',
        },
      },
      meta: {
        description:
          'Test a connection string, from a prompt or stdin, and save it',
        name: 'tamery connection create',
      },
      run: exitingWhenDone(({ args }) => createConnection(args)),
    }),
    delete: defineCommand({
      args: {
        ...connectionArg,
        yes: { description: 'Delete without asking', type: 'boolean' },
      },
      meta: {
        description: 'Delete a connection for everyone in its workspace',
        name: 'tamery connection delete',
      },
      run: exitingWhenDone(({ args }) => deleteConnection(args)),
    }),
    list: defineCommand({
      meta: {
        description: 'List your connections with their ids',
        name: 'tamery connection list',
      },
      run: reportingErrors(() => listConnections),
    }),
    update: defineCommand({
      args: {
        ...connectionArg,
        ...nameArgs,
        'connection-string': {
          description: 'Ask for a new connection string',
          type: 'boolean',
        },
      },
      meta: {
        description: 'Rename a connection, or change its label or string',
        name: 'tamery connection update',
      },
      run: exitingWhenDone(({ args }) => updateConnection(args)),
    }),
  },
})

const queryArgs = {
  ...connectionArg,
  sql: {
    description: 'The statement; without it, read from stdin',
    required: false,
    type: 'positional',
  },
  database: {
    description: "Run in another database than the connection's own",
    type: 'string',
    valueHint: 'name',
  },
  format: {
    default: 'table' as const,
    description: 'How to print the rows',
    options: [...FORMATS],
    type: 'enum',
  },
  'max-rows': {
    default: '1000',
    description: 'Stop after this many rows',
    type: 'string',
    valueHint: 'count',
  },
  write: {
    description: 'Allow statements that change data or schema',
    type: 'boolean',
  },
} satisfies ArgsDef

const main = defineCommand({
  default: 'help',
  meta: {
    description: 'Tamery from your terminal.',
    name: 'tamery',
    version: env.VERSION,
  },
  subCommands: {
    connection: connectionCommand,
    help: defineCommand({
      meta: { hidden: true, name: 'tamery' },
      run: () => printHelp(main),
    }),
    login: defineCommand({
      meta: {
        description: 'Sign this computer in to your Tamery account',
        name: 'tamery login',
      },
      run: reportingErrors(() => login),
    }),
    logout: defineCommand({
      meta: {
        description: 'Sign out, forgetting saved secrets and paired browsers',
        name: 'tamery logout',
      },
      run: reportingErrors(() => logout),
    }),
    machine: machineCommand,
    query: defineCommand({
      args: queryArgs,
      meta: {
        description: 'Run a statement on a connection, read-only by default',
        name: 'tamery query',
      },
      run: exitingWhenDone(({ args }) => query(args)),
    }),
    update: defineCommand({
      meta: {
        description: 'Update the CLI the way you installed it',
        name: 'tamery update',
      },
      run: reportingErrors(() => update),
    }),
    whoami: defineCommand({
      meta: {
        description: 'Show which account this computer is signed in to',
        name: 'tamery whoami',
      },
      run: reportingErrors(() => whoami),
    }),
  },
})

const rawArgs = process.argv.slice(2)
const wantsHelp = rawArgs.some((arg) => arg === '--help' || arg === '-h')
const wantsVersion =
  rawArgs.length === 1 && (rawArgs[0] === '--version' || rawArgs[0] === '-v')

if (wantsHelp) {
  await printHelp(await findCommand(main, rawArgs))
} else if (wantsVersion) {
  console.log(env.VERSION)
} else {
  await runCommand(main, { rawArgs }).catch(async (error: unknown) => {
    await printHelp(await findCommand(main, rawArgs))
    log.error(redactSecrets(toError(error).message))
    await exit(1)
  })
  await runtime.dispose()
}
