const TRAILING_SLASHES = /\/+$/u

// WARN: The router's own trailing-slash redirect is a temporary 307, which search engines ignore.
export const getTrailingSlashRedirect = (request: Request) => {
  const { pathname, search } = new URL(request.url)
  if (pathname === '/' || !pathname.endsWith('/')) {
    return null
  }
  return new Response(null, {
    headers: { Location: pathname.replace(TRAILING_SLASHES, '') + search },
    status: 308,
  })
}
