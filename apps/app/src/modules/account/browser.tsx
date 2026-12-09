import { LinkSquare02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { posthog } from '~/core/analytics/posthog'

type SocialProvider = 'github' | 'google'

// WARN(engine): Passkeys need a real browser origin and OAuth checks its state cookie in the finishing browser, so neither can start in the desktop app.
export const inBrowser = window.electron
  ? (connect?: SocialProvider) => {
      posthog.capture('security_opened_in_browser')
      window.open(
        `${import.meta.env.VITE_PUBLIC_WEB_URL}/settings/security${connect ? `?connect=${connect}` : ''}`
      )
    }
  : null

export const BrowserMark = () =>
  inBrowser && (
    <HugeiconsIcon
      icon={LinkSquare02Icon}
      strokeWidth={2}
      data-icon="inline-end"
    />
  )
