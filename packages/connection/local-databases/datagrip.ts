import { glob } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import { type } from 'arktype'
import { Effect, Option } from 'effect'
import { XMLParser } from 'fast-xml-parser'

import { guessConnection } from '../guess'
import { appDataDir } from './app-data'
import { Keychain, keychainUnlock } from './keychain'
import { finderFailed, parse, readText, validEntries } from './local-database'
import type { Finder } from './local-database'

const DATA_SOURCE_FILES = [
  path.join(appDataDir(), 'JetBrains/*/options/dataSources.xml'),
  path.join(appDataDir(), 'JetBrains/*/projects/*/.idea/dataSources.xml'),
  path.join(homedir(), 'DataGripProjects/*/.idea/dataSources.xml'),
]

const parser = new XMLParser({
  attributeNamePrefix: '',
  ignoreAttributes: false,
  isArray: (tag) => tag === 'component' || tag === 'data-source',
  parseTagValue: false,
})

const fileSchema = type({
  project: { component: type({ 'data-source?': 'unknown[]' }).array() },
})

const dataSourceSchema = type({
  'jdbc-url?': 'string',
  name: 'string',
  'user-name?': 'string',
  'uuid?': 'string',
})

const dataSourcesIn = (file: string) =>
  readText(file).pipe(
    Effect.andThen((contents) =>
      parse(() =>
        validEntries(
          dataSourceSchema,
          fileSchema
            .assert(parser.parse(contents))
            .project.component.flatMap(
              (component) => component['data-source'] ?? []
            )
        )
      )
    )
  )

export const dataGrip: Finder = {
  read: Effect.fn(function* readDataGrip(file: string) {
    const keychain = yield* Keychain
    const [dataSources, local] = yield* Effect.all(
      [
        dataSourcesIn(file),
        Effect.option(dataSourcesIn(file.replace(/\.xml$/u, '.local.xml'))),
      ],
      { concurrency: 'unbounded' }
    )
    const userOf = new Map(
      Option.getOrElse(local, () => []).map((dataSource) => [
        dataSource.uuid,
        dataSource['user-name'],
      ])
    )
    return dataSources.map(({ 'jdbc-url': url = '', name, uuid }) => {
      const parts = guessConnection(url)?.parts ?? {}
      // WARN: JetBrains' exact service name, em dash included: any other character finds nothing.
      const service = `IntelliJ Platform DB — ${uuid}`
      return {
        name,
        parts: { ...parts, user: parts.user || (uuid && userOf.get(uuid)) },
        unlock: uuid ? keychainUnlock(keychain, { service }) : undefined,
      }
    })
  }),
  source: 'DataGrip',
  targets: Effect.tryPromise(() =>
    Array.fromAsync(glob(DATA_SOURCE_FILES))
  ).pipe(Effect.mapError(finderFailed)),
}
