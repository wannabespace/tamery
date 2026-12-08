import { silently } from '@tamery/shared/utils'
import { createFileRoute, Outlet } from '@tanstack/react-router'
import { Effect } from 'effect'

import { Footer } from '~/components/footer'
import { Navbar } from '~/components/navbar'
import { ReleaseBar } from '~/components/release-bar'
import { releasesQueryOptions } from '~/core/api'
import { getOSIsomorphic } from '~/utils/os'

const RELEASE_BAR_WAIT_MS = 500

const MainLayout = () => (
  <div className="flex min-h-dvh flex-col overflow-x-clip">
    <ReleaseBar />
    <Navbar />
    <div className="flex-1">
      <Outlet />
    </div>
    <Footer />
  </div>
)

export const Route = createFileRoute('/_layout')({
  component: MainLayout,
  loader: async ({ context }) => {
    const [os] = await Promise.all([
      getOSIsomorphic(),
      Promise.race([
        silently(() =>
          context.queryClient.query({
            ...releasesQueryOptions,
            staleTime: 'static',
          })
        ),
        Effect.runPromise(Effect.sleep(RELEASE_BAR_WAIT_MS)),
      ]),
    ])
    return os
  },
})
