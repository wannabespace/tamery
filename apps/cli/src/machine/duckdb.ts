import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

import { log } from '@clack/prompts'
import { duckdbDriver } from '@tamery/connection/dialects/duckdb/driver'
import { Context, Duration, Effect, Layer, Schema } from 'effect'

import { configFiles } from '../config-files'
import { causedBy, DuckdbInstallFailed } from '../errors'

const driverPackageSchema = Schema.Struct({
  integrity: Schema.String,
  name: Schema.String,
  version: Schema.String,
})

type DriverPackage = typeof driverPackageSchema.Type

const decodeDriverPackages = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Array(driverPackageSchema))
)

const decodePackageMain = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({ main: Schema.optionalKey(Schema.String) })
  )
)

const failed = causedBy(DuckdbInstallFailed)

const attempt = <A>(run: () => PromiseLike<A>) =>
  Effect.tryPromise({ catch: failed, try: run })

const tarballUrl = ({ name, version }: DriverPackage) =>
  `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`

const download = Effect.fn(function* download(
  driverPackage: DriverPackage,
  folder: string
) {
  const response = yield* attempt(() => fetch(tarballUrl(driverPackage)))
  if (!response.ok) {
    return yield* new DuckdbInstallFailed({
      message: `The machine could not download DuckDB: npm answered ${response.status} for ${driverPackage.name}.`,
    })
  }
  const bytes = yield* attempt(() => response.bytes())
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  if (integrity !== driverPackage.integrity) {
    return yield* new DuckdbInstallFailed({
      message: `The machine refused the DuckDB it downloaded: ${driverPackage.name} differs from the one this machine was built with.`,
    })
  }
  const extracted = path.join(folder, 'extracted', driverPackage.name)
  yield* attempt(() => new Bun.Archive(bytes).extract(extracted))
  const installed = path.join(folder, 'node_modules', driverPackage.name)
  yield* attempt(() => fs.mkdir(path.dirname(installed), { recursive: true }))
  yield* attempt(() => fs.rename(path.join(extracted, 'package'), installed))
  // WARN(engine): A compiled Bun binary reads no package.json on disk, so a package resolves by name only through its root index.js.
  const packageJson = yield* attempt(() =>
    fs.readFile(path.join(installed, 'package.json'), 'utf-8')
  )
  const { main } = yield* decodePackageMain(packageJson).pipe(
    Effect.mapError(failed)
  )
  if (main && path.normalize(main) !== 'index.js') {
    yield* attempt(() =>
      fs.writeFile(
        path.join(installed, 'index.js'),
        `module.exports = require(${JSON.stringify(`./${path.normalize(main)}`)})\n`,
        { flag: 'wx' }
      )
    )
  }
})

const isInstalled = (folder: string) =>
  Effect.tryPromise(() =>
    fs.access(path.join(folder, 'node_modules', '@duckdb/node-api'))
  ).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )

/** WARN(race): Staged and renamed into place whole, so a cut-short download never looks installed and a racing machine's copy wins. */
const install = Effect.fn(function* install(
  packages: readonly DriverPackage[],
  folder: string
) {
  if (yield* isInstalled(folder)) {
    return
  }
  log.step('Downloading DuckDB for the machine. This happens once.')
  yield* attempt(() =>
    fs.mkdir(configFiles.duckdb, { mode: 0o700, recursive: true })
  )
  const staging = `${folder}.${randomUUID()}.tmp`
  yield* Effect.gen(function* installStaged() {
    yield* Effect.all(
      packages.map((item) => download(item, staging)),
      { concurrency: 'unbounded' }
    )
    yield* attempt(() =>
      fs.rm(path.join(staging, 'extracted'), { recursive: true })
    )
    yield* attempt(() => fs.rename(staging, folder)).pipe(
      Effect.catch((error) =>
        isInstalled(folder).pipe(
          Effect.flatMap((installed) =>
            installed ? Effect.void : Effect.fail(error)
          )
        )
      )
    )
  }).pipe(
    Effect.ensuring(
      Effect.promise(() => fs.rm(staging, { force: true, recursive: true }))
    )
  )
})

const installOnce = Effect.gen(function* installOnce() {
  if (!import.meta.env.DUCKDB_PACKAGES) {
    return
  }
  const packages = yield* decodeDriverPackages(
    import.meta.env.DUCKDB_PACKAGES
  ).pipe(Effect.mapError(failed))
  const folder = path.join(configFiles.duckdb, packages[0]?.version ?? '')
  yield* install(packages, folder)
  duckdbDriver.use(() =>
    createRequire(path.join(folder, 'index.js'))('@duckdb/node-api')
  )
})

const make = Effect.gen(function* makeDuckdb() {
  const [installed, forget] = yield* Effect.cachedInvalidateWithTTL(
    installOnce,
    Duration.infinity
  )
  return { install: installed.pipe(Effect.tapError(() => forget)) }
})

export class Duckdb extends Context.Service<
  Duckdb,
  Effect.Success<typeof make>
>()('cli/Duckdb') {
  static readonly layer = Layer.effect(this, make)
}
