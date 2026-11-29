import { LinkSquare02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { posthog } from '~/lib/posthog'

type SocialProvider = 'github' | 'google'

// oxlint-disable-next-line tamery/no-comments
// A passkey needs a real browser origin and OAuth checks its state cookie in the browser that finishes the flow, so neither can start in the desktop app.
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
