import { createFileRoute } from '@tanstack/react-router'

import { SITE_URL } from '~/constants'
import { source } from '~/content/source'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () => {
        const urls = source
          .getPages()
          .map(
            ({ data: { lastModified }, url }) =>
              `<url><loc>${SITE_URL}${url}</loc>${lastModified ? `<lastmod>${lastModified.toISOString()}</lastmod>` : ''}</url>`
          )

        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
          { headers: { 'Content-Type': 'application/xml' } }
        )
      },
    },
  },
})
