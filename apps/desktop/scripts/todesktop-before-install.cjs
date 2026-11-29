const { rm, writeFile } = require('node:fs/promises')
const path = require('node:path')

module.exports = async function toDesktopBeforeInstall({
  pkgJsonPath,
  pkgJson,
  appDir,
}) {
  // oxlint-disable-next-line tamery/no-comments
  /*
   * The monorepo root isn't uploaded, so the app installs as its own workspace. Keep allowBuilds in sync with the root's:
   * pnpm fails the install on any build script left unlisted. cpu-features stays out: Electron Builder rebuilds every
   * binding.gyp, and this one builds only after its own install script. nodeLinker: hoisted, since Node's ESM resolver
   * can't follow pnpm's symlinks inside app.asar. supportedArchitectures: per-CPU prebuilds (@napi-rs/keyring) would be
   * missing from a build for the other arch or a universal one.
   */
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
