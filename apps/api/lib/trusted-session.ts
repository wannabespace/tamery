import { SSR_SESSION_HEADER } from '@tamery/shared/constants'

import { safeEqual } from './safe-equal'

const PROXY_SESSION_HEADER = 'x-proxy-token'

export const trustedSessionCaller = (
  headers: Headers,
  secrets: { proxy: string; ssr: string }
) =>
  safeEqual(headers.get(PROXY_SESSION_HEADER) ?? '', secrets.proxy) ||
  safeEqual(headers.get(SSR_SESSION_HEADER) ?? '', secrets.ssr)
