import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'

import { Schema } from 'effect'

import { env } from '../src/env'
import type { Target } from './targets'
import { getBinaryName, isTarget, TARGETS } from './targets'

const DIST = path.join(import.meta.dirname, '..', 'dist')
const CONNECTION_SOURCE = /packages\/connection\/.+\.ts$/u
const LOCKFILE = path.join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'pnpm-lock.yaml'
)
const DUCKDB_API = '@duckdb/node-api'
const DUCKDB_BINDINGS = '@duckdb/node-bindings'

const decodeLockfile = Schema.decodeUnknownSync(
  Schema.Struct({
    catalogs: Schema.Struct({
      default: Schema.Struct({
        [DUCKDB_API]: Schema.Struct({ version: Schema.String }),
      }),
    }),
    packages: Schema.Record(
      Schema.String,
      Schema.Struct({
        resolution: Schema.Struct({
          integrity: Schema.optionalKey(Schema.String),
        }),
      })
    ),
    snapshots: Schema.Record(
      Schema.String,
      Schema.Struct({
        dependencies: Schema.optionalKey(
          Schema.Record(Schema.String, Schema.String)
        ),
      })
    ),
  })
)

const getDuckdbPackages = async (target: Target) => {
  // WARN(engine): pnpm's lockfile holds its own document first and the workspace's last.
  const { catalogs, packages, snapshots } = decodeLockfile(
    [Bun.YAML.parse(await Bun.file(LOCKFILE).text())].flat().at(-1)
  )
  const { version } = catalogs.default[DUCKDB_API]
  const bindings = `${DUCKDB_BINDINGS}@${version}`
  return [
    [DUCKDB_API, version],
    [DUCKDB_BINDINGS, version],
    [`${DUCKDB_BINDINGS}-${target.replace('windows', 'win32')}`, version],
    ...Object.entries(snapshots[bindings]?.dependencies ?? {}),
  ].map(([name, pinned]) => {
    const integrity = packages[`${name}@${pinned}`]?.resolution.integrity
    if (!integrity) {
      throw new Error(`pnpm-lock.yaml has no checksum for ${name}@${pinned}.`)
    }
    return { integrity, name, version: pinned }
  })
}

const bundleDrivers: Bun.BunPlugin = {
  name: 'bundle-drivers',
  setup: (build) => {
    build.onLoad({ filter: CONNECTION_SOURCE }, async ({ path: file }) => {
      const source = await Bun.file(file).text()
      const contents = source
        .replace('const require = createRequire(import.meta.url)', '')
        .replaceAll('createRequire(import.meta.url)(', 'require(')
      if (contents.includes('createRequire(')) {
        throw new Error(`${file}: a createRequire the build cannot bundle.`)
      }
      return { contents, loader: 'ts' }
    })
  },
}

const { values } = parseArgs({
  options: { all: { type: 'boolean' }, target: { type: 'string' } },
})
const requested =
  values.target ??
  `${process.platform === 'win32' ? 'windows' : process.platform}-${process.arch}`
if (!values.all && !isTarget(requested)) {
  throw new Error(
    `Unknown target ${requested}. Pick one of: ${Object.keys(TARGETS).join(', ')}.`
  )
}
const targets = Object.keys(TARGETS)
  .filter(isTarget)
  .filter((target) => values.all || target === requested)

fs.rmSync(DIST, { force: true, recursive: true })
await Promise.all(
  targets.map(async (target) => {
    const outfile = path.join(
      DIST,
      `tamery-${target}${path.extname(getBinaryName(target))}`
    )
    const result = await Bun.build({
      compile: {
        autoloadBunfig: false,
        autoloadDotenv: false,
        outfile,
        target: TARGETS[target],
      },
      define: {
        'import.meta.env.API_URL': JSON.stringify(env.API_URL),
        'import.meta.env.DUCKDB_PACKAGES': JSON.stringify(
          JSON.stringify(await getDuckdbPackages(target))
        ),
        'import.meta.env.MAIN_URL': JSON.stringify(env.MAIN_URL),
        'import.meta.env.POSTHOG_TOKEN': JSON.stringify(
          env.POSTHOG_TOKEN ?? ''
        ),
        'import.meta.env.WEB_URL': JSON.stringify(env.WEB_URL),
      },
      entrypoints: [path.join(import.meta.dirname, '..', 'src', 'index.ts')],
      external: [
        'cpu-features',
        '*.node',
        '@duckdb/node-api',
        '@napi-rs/keyring',
      ],
      minify: true,
      plugins: [bundleDrivers],
    })
    if (!result.success) {
      throw new Error(`${target}: ${result.logs.join('\n')}`)
    }
    console.log(`Built ${path.relative(process.cwd(), outfile)}`)
  })
)
