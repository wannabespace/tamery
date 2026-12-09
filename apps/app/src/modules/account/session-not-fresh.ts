import { toast } from 'sonner'

import { useSignOut } from '~/modules/user-menu/use-sign-out'

// WARN(engine): Never compare against authClient.$ERROR_CODES: it exists only in types and is a path proxy at runtime.
export const SESSION_NOT_FRESH_CODE = 'SESSION_NOT_FRESH'

export const useSessionNotFreshToast = () => {
  const { signOut } = useSignOut()

  return (task: string) =>
    toast.error(`Sign in again to ${task}`, {
      action: {
        label: 'Sign in',
        onClick: () => signOut(location.pathname + location.search),
      },
      description: 'For your security, this needs a recent sign-in.',
    })
}
