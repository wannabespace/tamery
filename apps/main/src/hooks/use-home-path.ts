import { authClient } from '~/core/auth'

export const useHomePath = () =>
  authClient.useSession().data?.user ? '/home' : '/'
