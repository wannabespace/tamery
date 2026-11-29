import { pageSchema } from 'fumadocs-core/source/schema'
import { applyMdxPreset } from 'fumadocs-mdx/config'
import { defineDocs } from 'fumadocs-mdx/macro'
import { z } from 'zod'

export const docs = defineDocs({
  dir: '../../docs',
  docs: {
    async: true,
    files: ['**/*.mdx'],
    lastModified: true,
    // oxlint-disable-next-line tamery/no-comments
    // Shiki output drops the fence language class the kit's CodeBlock highlights by.
    mdxOptions: applyMdxPreset({
      rehypeCodeOptions: false,
      // oxlint-disable-next-line tamery/no-comments
      // No mdxJsxFlowElement: a textless `<Card href>` would match by its href as an empty result.
      remarkStructureOptions: {
        types: ['heading', 'paragraph', 'blockquote', 'table'],
      },
    }),
    schema: pageSchema.extend({
      keywords: z.array(z.string()).optional(),
      sidebarTitle: z.string().optional(),
    }),
  },
})
