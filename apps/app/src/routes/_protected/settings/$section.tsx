import { noop } from '@tamery/shared/utils'
import {
  createFileRoute,
  getRouteApi,
  notFound,
  redirect,
} from '@tanstack/react-router'
import { z } from 'zod'

import { settingsSections } from '~/core/settings/sections'

const { useLoaderData } = getRouteApi('/_protected/settings/$section')

// WARN(contract): Bookmarks and links outside the app still open the pages that moved into another one.
const MOVED = new Map([
  ['plan', 'billing'],
  ['providers', 'ai'],
])

const SettingsSectionPage = () => {
  const { component: Section } = useLoaderData()

  return <Section />
}

export const Route = createFileRoute('/_protected/settings/$section')({
  loader: ({ params }) => {
    const moved = MOVED.get(params.section)
    if (moved) {
      throw redirect({
        params: { section: moved },
        replace: true,
        to: '/settings/$section',
      })
    }
    const section = settingsSections.find(({ slug }) => slug === params.section)
    if (!section) {
      throw notFound()
    }
    section.load?.().catch(noop)
    return section
  },
  component: SettingsSectionPage,
  validateSearch: z.object({
    add: z.literal('provider').optional(),
    connect: z.enum(['github', 'google']).optional(),
    error: z.string().optional(),
  }),
})
