import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

const SECTIONS: Partial<Record<string, string>> = {
  authentication: 'security',
  billing: 'billing',
  credits: 'billing',
  settings: 'account',
}

export const Route = createFileRoute('/account/$')({
  validateSearch: z.object({
    subscription: z.string().optional(),
    type: z.string().optional(),
  }),
  beforeLoad: ({ params, search }) => {
    const fromDesktop = search.type === 'desktop'
    if (fromDesktop && search.subscription) {
      throw redirect({ search: { type: 'desktop' }, to: '/open' })
    }
    throw redirect({
      href: `${import.meta.env.VITE_PUBLIC_WEB_URL}/settings/${SECTIONS[params._splat ?? ''] ?? 'account'}${fromDesktop ? '?type=desktop' : ''}`,
    })
  },
})
