import { createFileRoute, redirect } from '@tanstack/react-router'

import { authClient } from '~/core/auth'

import { AuthForm } from './-components/auth-form'

export const Route = createFileRoute('/_auth/sign-in')({
  component: AuthForm,
  loader: async () => {
    const { data } = await authClient.getSession()

    if (data?.user) {
      throw redirect({ href: import.meta.env.VITE_PUBLIC_WEB_URL })
    }
  },
})
