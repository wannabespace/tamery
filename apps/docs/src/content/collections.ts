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
    // WARN(engine): Shiki output drops the fence language class the kit's CodeBlock highlights by.
    mdxOptions: applyMdxPreset({
      rehypeCodeOptions: false,
      // WARN(engine): No mdxJsxFlowElement, or a textless `<Card href>` would match by its href as an empty result.
      remarkStructureOptions: {
        types: ['heading', 'paragraph', 'blockquote', 'table'],
      },
    }),
    // WARN(engine): The Markdown export imports `fumadocs-core`, which a page in the root `docs/` cannot resolve.
    postprocess: { includeProcessedMarkdown: false },
    schema: pageSchema.extend({
      keywords: z.array(z.string()).optional(),
      sidebarTitle: z.string().optional(),
    }),
  },
})
