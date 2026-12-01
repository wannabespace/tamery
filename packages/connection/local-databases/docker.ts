import { once } from 'node:events'
import { get } from 'node:http'
import { homedir } from 'node:os'
import path from 'node:path'
import { text } from 'node:stream/consumers'

import {
  ConnectionType,
  getDialect,
  Dialect,
} from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import {
  getConnectionType,
  HTTPS_FROM_PORT,
  TYPE_OF_DEFAULT_PORT,
} from '../connection-parts'
import { partsOfVariables } from '../guess/env'
import { mergeParts } from '../guess/parts'
import type { Finder } from './local-database'
import { decode, findEach, finderFailed } from './local-database'

const { DOCKER_HOST } = process.env

const SOCKETS = (
  DOCKER_HOST
    ? [/^unix:\/\/(?<path>.+)$/u.exec(DOCKER_HOST)?.groups?.path]
    : [
        '/var/run/docker.sock',
        path.join(homedir(), '.docker/run/docker.sock'),
        path.join(homedir(), '.orbstack/run/docker.sock'),
        path.join(homedir(), '.colima/default/docker.sock'),
        path.join(homedir(), '.rd/docker.sock'),
        String.raw`\\.\pipe\docker_engine`,
      ]
).filter((socket) => socket !== undefined)

const ANSWER_TIMEOUT = '2 seconds'
const ANY_ADDRESS = new Set(['', '0.0.0.0', '::'])

const IMAGE_USERS: Partial<Record<Dialect, string>> = {
  [Dialect.ClickHouse]: 'default',
  [Dialect.MSSQL]: 'sa',
  [Dialect.MySQL]: 'root',
  [Dialect.Oracle]: 'system',
  [Dialect.Postgres]: 'postgres',
}

const ORACLE_IMAGE_SERVICES: Record<string, string> = {
  'container-registry.oracle.com/database/express': 'XEPDB1',
  'container-registry.oracle.com/database/free': 'FREEPDB1',
  'gvenzl/oracle-free': 'FREEPDB1',
  'gvenzl/oracle-xe': 'XEPDB1',
}

const containersSchema = Schema.Array(
  Schema.Struct({
    Id: Schema.String,
    Image: Schema.String,
    Names: Schema.Array(Schema.String),
    Ports: Schema.Array(
      Schema.Struct({
        IP: Schema.optional(Schema.String),
        PrivatePort: Schema.Number,
        PublicPort: Schema.optional(Schema.Number),
      })
    ),
  })
)

const inspectSchema = Schema.Struct({
  Config: Schema.Struct({ Env: Schema.Array(Schema.String) }),
})

const dockerGet = (socketPath: string, urlPath: string) =>
  Effect.tryPromise(async (signal) => {
    const request = get({ path: urlPath, signal, socketPath })
    const [response] = await once(request, 'response')
    return JSON.parse(await text(response))
  }).pipe(Effect.timeout(ANSWER_TIMEOUT), Effect.mapError(finderFailed))

export const docker: Finder = {
  read: Effect.fn(function* readDocker(socketPath: string) {
    const containers = yield* dockerGet(socketPath, '/containers/json').pipe(
      Effect.andThen(decode(containersSchema))
    )
    return yield* findEach(
      containers,
      Effect.fn(function* readContainer({ Id, Image, Names, Ports }) {
        const published = Ports.flatMap(
          ({ IP = '', PrivatePort, PublicPort }) => {
            const connectionType = TYPE_OF_DEFAULT_PORT[PrivatePort]
            return connectionType && PublicPort
              ? [
                  {
                    connectionType,
                    host: ANY_ADDRESS.has(IP) ? 'localhost' : IP,
                    port: String(PublicPort),
                  },
                ]
              : []
          }
        )
        if (published.length === 0) {
          return []
        }
        const { Config } = yield* dockerGet(
          socketPath,
          `/containers/${Id}/json`
        ).pipe(Effect.andThen(decode(inspectSchema)))
        // WARN(engine): Not `variablesOfLines`: a container's value is exact, so quotes and ` #` belong to the password.
        const variables: Record<string, string> = Object.fromEntries(
          Config.Env.map((variable) => {
            const equals = variable.indexOf('=')
            return [variable.slice(0, equals), variable.slice(equals + 1)]
          })
        )
        const env = partsOfVariables(variables) ?? {}
        const name = Names[0]?.replace(/^\//u, '') ?? ''
        const repository = Image.replace(/[:@][^/]*$/u, '')
        const named = [
          getConnectionType(repository.split('/').at(-1) ?? ''),
          env.type,
        ]
        return published.map(({ connectionType, ...server }) => {
          const dialect = getDialect(connectionType)
          const parts = mergeParts(
            {
              ...server,
              // WARN(engine): The image's HTTP port is plain text whatever port it is published on.
              https: dialect === Dialect.ClickHouse ? false : HTTPS_FROM_PORT,
              type:
                named.find(
                  (candidate) => candidate && getDialect(candidate) === dialect
                ) ?? connectionType,
            },
            // WARN(race): Ahead of `env`: gvenzl's ORACLE_PASSWORD is SYSTEM's, and the app account beside it must win.
            dialect === Dialect.Oracle
              ? {
                  password: variables.APP_USER_PASSWORD,
                  user: variables.APP_USER,
                }
              : {},
            env,
            {
              database: ORACLE_IMAGE_SERVICES[repository],
              user: IMAGE_USERS[dialect],
            }
          )
          return {
            name,
            parts:
              connectionType === ConnectionType.Postgres
                ? { database: parts.user, ...parts }
                : parts,
          }
        })
      })
    )
  }),
  source: 'Docker',
  targets: Effect.succeed(SOCKETS),
}
