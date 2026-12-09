import type { auth } from '../auth/auth'
import type { AiPayer, AiProviderRow, Subscription } from '../modules/billing'

declare module '@tamery/api-contract/context' {
  interface ServerTypes {
    readonly aiPayer: AiPayer
    readonly aiProviderRow: AiProviderRow
    readonly session: NonNullable<
      Awaited<ReturnType<typeof auth.api.getSession>>
    >
    readonly subscription: Subscription
  }
}

// WARN(deprecated): MIN_DESKTOP_VERSION is a 0.x minor (1.x is held back by RPC_MIN_VERSION); remove after 2027-01.
export const isDesktopOutdated = (
  headers: Headers,
  minDesktopVersion: number | undefined
) => {
  const [major, minor] =
    (headers.get('x-app-version') || headers.get('x-desktop-version'))
      ?.split('.')
      .map(Number) ?? []
  return (
    headers.get('x-desktop') === 'true' &&
    major === 0 &&
    !!minDesktopVersion &&
    !!minor &&
    minor < minDesktopVersion
  )
}
