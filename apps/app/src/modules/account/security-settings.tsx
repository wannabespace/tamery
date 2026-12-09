import { useQuery } from '@tanstack/react-query'

import { API_QUERY_KEY } from '~/core/api/query-client'
import { authClient } from '~/core/auth/auth'

import { SignInMethods } from './sign-in-methods'
import { TwoFactor } from './two-factor'

export const passkeysQuery = {
  queryFn: () =>
    authClient.passkey.listUserPasskeys({ fetchOptions: { throw: true } }),
  queryKey: [API_QUERY_KEY, 'auth', 'passkeys'],
}

export const SecuritySettings = () => {
  const { data: session } = authClient.useSession()
  const { data: passkeys, refetch: refetchPasskeys } = useQuery(passkeysQuery)

  if (!(session && passkeys)) {
    return null
  }

  return (
    <>
      <SignInMethods
        email={session.user.email}
        passkeys={passkeys}
        onPasskeysChange={refetchPasskeys}
      />
      <TwoFactor
        hasPasskey={passkeys.length > 0}
        twoFactorEnabled={session.user.twoFactorEnabled ?? false}
      />
    </>
  )
}
