import { getTrailingSlashRedirect } from '@tamery/shared/net/trailing-slash'
import { createMiddleware, createStart } from '@tanstack/react-start'

import docsConfig from '../../../docs/docs.json'

const trailingSlashMiddleware = createMiddleware().server(
  ({ next, request }) => getTrailingSlashRedirect(request) ?? next()
)

const movedPageMiddleware = createMiddleware().server(({ next, request }) => {
  const { pathname } = new URL(request.url)
  const moved = docsConfig.redirects.find(({ source }) => source === pathname)
  return moved
    ? new Response(null, {
        headers: { Location: moved.destination },
        status: 308,
      })
    : next()
})

export const startInstance = createStart(() => ({
  requestMiddleware: [trailingSlashMiddleware, movedPageMiddleware],
}))
