import { createHash } from 'node:crypto'

import type { Plugin } from 'vite'

import { PLUGIN_NAME, replaceMarkers } from './utils.ts'

interface InlineHtmlOptions {
  scripts: { marker: string; entry: string }[]
  // oxlint-disable-next-line tamery/no-comments
  // Build-only: dev keeps 'unsafe-inline' because Vite injects the Fast Refresh preamble, whose bytes we never see.
  cspMarker?: string
}

const bundleScript = async (root: string, entry: string) => {
  const { build } = await import('vite')
  const result = await build({
    build: {
      lib: { entry, fileName: 'inline', formats: ['iife'], name: 'inline' },
      write: false,
    },
    configFile: false,
    logLevel: 'error',
    root,
  })

  const [bundle] = Array.isArray(result) ? result : [result]
  const chunk = 'output' in bundle ? bundle.output[0] : null

  if (chunk?.type !== 'chunk') {
    throw new Error(`[${PLUGIN_NAME}] ${entry} produced no chunk`)
  }

  return chunk.code
}

// oxlint-disable-next-line tamery/no-comments
// Hash the text exactly as it sits between the tags, or the CSP misses what the browser parses.
const scriptHash = (code: string) =>
  `'sha256-${createHash('sha256').update(code).digest('base64')}'`

export const inlineHtml = ({
  scripts,
  cspMarker,
}: InlineHtmlOptions): Plugin => {
  let bundles = new Map<string, Promise<string>>()
  let root: string
  let isBuild = false

  return {
    configResolved({ root: resolved, command }) {
      root = resolved
      isBuild = command === 'build'
    },
    configureServer(server) {
      server.watcher.on('change', (file) => {
        if (file.startsWith(root)) {
          bundles = new Map()
        }
      })
    },
    name: PLUGIN_NAME,
    async transformIndexHtml(html) {
      const inlined = await Promise.all(
        scripts.map(async ({ marker, entry }) => {
          const code = bundles.get(entry) ?? bundleScript(root, entry)
          bundles.set(entry, code)

          return { code: await code, marker }
        })
      )

      const replacements: [string, string][] = inlined.map(
        ({ marker, code }) => [marker, `<script>${code}</script>`]
      )

      if (cspMarker) {
        replacements.push([
          cspMarker,
          isBuild
            ? inlined.map(({ code }) => scriptHash(code)).join(' ')
            : `'unsafe-inline'`,
        ])
      }

      return replaceMarkers(html, replacements)
    },
  }
}
