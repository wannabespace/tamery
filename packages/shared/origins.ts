// oxlint-disable-next-line tamery/no-comments
// Never a wildcard: the session cookie covers every `*.tamery.app` host, so any script there could read `connections.list`.
export const ORIGINS = {
  share: 'https://share.tamery.app',
  site: 'https://tamery.app',
  web: 'https://web.tamery.app',
} as const

export const isDevelopmentOrigin = (origin: string) =>
  origin.startsWith('http://localhost:') ||
  (URL.parse(origin)?.hostname.endsWith('.local.tamery.app') ?? false)
