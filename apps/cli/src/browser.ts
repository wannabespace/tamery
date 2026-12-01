import process from 'node:process'

import { Effect } from 'effect'

/** WARN(engine): `cmd /c start` would split a URL at its `&`. */
const OPENERS: Partial<Record<NodeJS.Platform, string[]>> = {
  darwin: ['open'],
  win32: ['rundll32', 'url.dll,FileProtocolHandler'],
}

export const openBrowser = (url: string) =>
  Effect.try(() =>
    Bun.spawn([...(OPENERS[process.platform] ?? ['xdg-open']), url], {
      stdio: ['ignore', 'ignore', 'ignore'],
    })
  ).pipe(Effect.ignore)
