import { useSession } from './use-session'
import { useSignIn } from './use-sign-in'
import { Welcome } from './welcome'

export const SignInScreen = () => {
  const session = useSession()
  const { error, isPending, signIn } = useSignIn()
  const notice = session.status === 'signedOut' ? session.notice : null

  return (
    <Welcome
      isPending={isPending}
      message={error ?? notice}
      onContinue={signIn}
    />
  )
}
