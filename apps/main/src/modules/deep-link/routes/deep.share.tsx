import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

export const Route = createFileRoute('/deep/share')({
  validateSearch: z.object({
    // WARN(security): Without the leading slash, `@host` appended to the share origin names another host.
    path: z.string().regex(/^\//u),
  }),
  beforeLoad: ({ context, search: { path } }) => {
    if (context.session) {
      throw redirect({
        href: `${import.meta.env.VITE_PUBLIC_SHARE_URL}${path}`,
      })
    }

    throw redirect({
      to: '/sign-in',
      search: {
        redirectPath: `/deep/share?${new URLSearchParams({ path })}`,
      },
    })
  },
})
