import { createFileRoute } from '@tanstack/react-router'
import { createFromSource } from 'fumadocs-core/search/server'

import { SEARCH_KEYWORDS_ANCHOR } from '~/constants'
import { source } from '~/lib/source'

// oxlint-disable-next-line tamery/no-comments
// Keywords get their own record, which the palette hides by its anchor: zbsearch matches only `content`, and in the title they sink its BM25 rank.
const server = createFromSource(source, {
  async buildIndex(page) {
    const { description, keywords, title } = page.data
    const structuredData = await page.data.structuredData()

    return {
      description,
      id: page.url,
      structuredData: keywords
        ? {
            ...structuredData,
            contents: [
              ...structuredData.contents,
              { content: keywords.join(' '), heading: SEARCH_KEYWORDS_ANCHOR },
            ],
          }
        : structuredData,
      title,
      url: page.url,
    }
  },
})

export const Route = createFileRoute('/api/search')({
  server: {
    handlers: {
      GET: ({ request }) => server.GET(request),
    },
  },
})
