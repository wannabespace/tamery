import process from 'node:process'

import type { MACHINE_INSTALL_COMMANDS } from '@tamery/shared/machine'

// oxlint-disable-next-line tamery/no-comments
/** Matched by folder, never substring: a user or prefix named after a package manager must not pass for its global folder. */
export const detectInstaller = (
  execPath: string,
  platform: NodeJS.Platform
): keyof typeof MACHINE_INSTALL_COMMANDS => {
  const path = execPath.toLowerCase().replaceAll('\\', '/')
  if (!path.includes('/node_modules/')) {
    return platform === 'win32' ? 'powershell' : 'shell'
  }
  if (/\/\.?pnpm\//u.test(path)) {
    return 'pnpm'
  }
  if (path.includes('/install/global/node_modules/')) {
    return 'bun'
  }
  return /\/yarn\/(?:data\/)?global\//u.test(path) ? 'yarn' : 'npm'
}

export const installer = detectInstaller(process.execPath, process.platform)
