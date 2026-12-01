const { rm, writeFile } = require('node:fs/promises')
const path = require('node:path')

module.exports = async function toDesktopBeforeInstall({
  pkgJsonPath,
  pkgJson,
  appDir,
}) {
  // WARN(sync): Keep allowBuilds in sync with the root `pnpm-workspace.yaml`, which isn't uploaded, as pnpm fails on unlisted builds.
  // WARN(engine): cpu-features stays out because Electron Builder rebuilds it too early, and hoisted because Node's ESM can't follow symlinks in app.asar.
  await writeFile(
    path.join(appDir, 'pnpm-workspace.yaml'),
    `packages:
  - .
nodeLinker: hoisted
supportedArchitectures:
  os: [current]
  cpu: [x64, arm64]
ignoredOptionalDependencies:
  - cpu-features
allowBuilds:
  electron: true
  oracledb: false
  ssh2: false
`
  )

  await rm(path.join(appDir, 'bundledPackages'), {
    force: true,
    recursive: true,
  })

  const unresolved = Object.entries(pkgJson.dependencies ?? {})
    .filter(
      ([, spec]) => typeof spec === 'string' && spec.startsWith('catalog:')
    )
    .map(([name]) => name)

  if (unresolved.length > 0) {
    throw new Error(
      `Expected the ToDesktop CLI to resolve catalog: versions before this hook, but these are still unresolved: ${unresolved.join(', ')}`
    )
  }

  const electron = pkgJson.devDependencies?.electron
  pkgJson.devDependencies = electron ? { electron } : {}

  delete pkgJson.optionalDependencies
  delete pkgJson.peerDependencies

  await writeFile(pkgJsonPath, `${JSON.stringify(pkgJson, null, 2)}\n`)
}
