import { createFileRoute, redirect } from '@tanstack/react-router'

import { settingsSections } from '~/core/settings/sections'
import { mobileLayoutQuery } from '~/core/shell/media'

export const Route = createFileRoute('/_protected/settings/')({
  loader: () => {
    const [first] = settingsSections
    if (first && !mobileLayoutQuery.get()) {
      throw redirect({
        params: { section: first.slug },
        replace: true,
        to: '/settings/$section',
      })
    }
  },
})
