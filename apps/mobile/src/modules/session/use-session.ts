import { useSubscription } from 'seitu/react'

import { sessionStore } from '~/core/auth/session'

export const useSession = () => useSubscription(sessionStore)
