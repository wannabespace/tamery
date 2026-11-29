import { defineConfig } from 'oxlint'
import core from 'ultracite/oxlint/core'
import react from 'ultracite/oxlint/react'
import tanstack from 'ultracite/oxlint/tanstack'

// @ts-expect-error extension
import { ignorePatterns } from './oxc.ignore.ts'

const callSiteClasses = [
  'layout',
  'motion',
  'opacity',
  'truncate',
  'focus-ring',
  'no-scrollbar',
  'scroll-fade',
  'scroll-fade-x',
  'table-scroller',
  'ph-no-capture',
]

const restrictedClasses = [
  {
    message: 'No `dark:`: pick a token that adapts to the theme.',
    pattern: '(^|:)dark:',
  },
  {
    message: 'No pixel font sizes: add a rem token in `@theme`.',
    pattern: String.raw`(^|:)!?text-\[(length:)?[\d.]+px\]!?$`,
  },
  {
    message: 'color-mix in oklch rotates hue: mix in oklab.',
    pattern: 'color-mix\\(in_oklch',
  },
  {
    message: '`--body` is never a text, ring or border colour.',
    pattern: String.raw`(^|:)!?(text|caret|decoration|outline|divide|border(-[xytrblse])?|(inset-)?ring(-offset)?)-body(/|!|$)`,
  },
]

const cursorPointer = {
  message: 'No `cursor-pointer`: controls keep the arrow like native macOS.',
  pattern: '(^|:)!?cursor-pointer!?$',
}

const restrictedImports = [
  {
    message: 'Faker only from `@faker-js/faker/locale/en`.',
    name: '@faker-js/faker',
  },
  {
    importNames: ['useVirtualizer'],
    message:
      'Use `@tamery/ui/hooks/use-virtualizer`: the compiler bails out of the caller.',
    name: '@tanstack/react-virtual',
  },
  {
    importNames: ['generateObject'],
    message:
      'Structured output is `generateText` + `Output.object`: `generateObject` skips the usage hook.',
    name: 'ai',
  },
  {
    message:
      'Client plugins come from `better-auth/client/plugins` or a plugin subpath; this is the server barrel.',
    name: 'better-auth/plugins',
  },
  {
    message: 'Render Markdown with the kit `Response`.',
    name: 'react-markdown',
  },
]

const posthogImports = {
  message: "PostHog only through the app's `~/lib/posthog` facade.",
  regex: '^posthog-js(/|$)',
}

const zodImports = {
  message:
    'Schemas are ArkType; Zod only for MCP tool schemas, codegen output and docs collections.',
  regex: '^zod(/|$)',
}

const restrictedImportPatterns = [posthogImports, zodImports]

const committedTests = ['describe', 'it', 'test'].flatMap((object) =>
  ['only', 'skip'].map((property) => ({
    message: 'No committed `.only`/`.skip`.',
    object,
    property,
  }))
)

const forwardRef = 'React 19 takes `ref` as a prop.'

const memo =
  'React Compiler memoizes; keep it only where `exhaustive-deps` demands a stable identity, behind a directive.'

const compilerReactApis = { forwardRef, useCallback: memo, useMemo: memo }

export default defineConfig({
  extends: [core, react, tanstack],
  ignorePatterns: [...(core.ignorePatterns || []), ...ignorePatterns],
  jsPlugins: ['oxlint-tailwindcss', '@shadcn/lint', './oxc.tamery.ts'],
  overrides: [
    {
      files: ['apps/app/src/core/{queries,runtime}/**'],
      // oxlint-disable-next-line tamery/no-comments
      // Kysely's case builder spells its branches .then(); no promise involved.
      rules: { 'promise/prefer-await-to-then': 'off' },
    },
    {
      files: ['apps/desktop/src/main/**'],
      // oxlint-disable-next-line tamery/no-comments
      // No window here: utility-process and MessagePortMain ports take no target origin.
      rules: { 'unicorn/require-post-message-target-origin': 'off' },
    },
    {
      files: ['packages/ui/src/components/**'],
      rules: {
        'shadcn/no-arbitrary-values': 'off',
        'shadcn/no-restyle': 'off',
        'shadcn/require-static-classes': 'off',
      },
    },
    {
      files: ['packages/ui/src/components/{brand,icons}/**'],
      // oxlint-disable-next-line tamery/no-comments
      // Logos keep their own artwork colors.
      rules: { 'shadcn/no-raw-colors': 'off' },
    },
    {
      files: ['apps/api/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              ...restrictedImports.filter(
                ({ name }) => name !== 'better-auth/plugins'
              ),
              ...['crypto', 'node:crypto'].map((name) => ({
                importNames: ['timingSafeEqual'],
                message:
                  'Compare a caller-sent secret with `safeEqual`: `timingSafeEqual` throws on a caller-chosen length.',
                name,
              })),
            ],
            patterns: restrictedImportPatterns,
          },
        ],
      },
    },
    {
      files: ['apps/*/src/lib/posthog.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { paths: restrictedImports, patterns: [zodImports] },
        ],
      },
    },
    {
      files: [
        'apps/desktop/src/main/lib/mcp-tools.ts',
        'apps/docs/src/lib/collections.ts',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          { paths: restrictedImports, patterns: [posthogImports] },
        ],
      },
    },
    {
      files: ['apps/app/**'],
      rules: {
        'no-restricted-properties': [
          'error',
          ...committedTests,
          {
            message: 'Read the session with `getSessionUser` (works offline).',
            object: 'authClient',
            property: 'getSession',
          },
          {
            message: 'Read workspaces from `workspacesCollection` (offline).',
            object: 'authClient',
            property: 'useListOrganizations',
          },
        ],
        'tamery/no-restricted-react-apis': ['error', compilerReactApis],
        'tamery/no-connection-route-api': 'error',
        'tamery/no-import-meta-glob': 'error',
      },
    },
    {
      files: ['apps/app/src/core/connection/route.ts'],
      rules: { 'tamery/no-connection-route-api': 'off' },
    },
    {
      files: ['apps/main/**'],
      rules: {
        'tamery/no-import-meta-glob': 'error',
        'tamery/no-restricted-react-apis': ['error', compilerReactApis],
      },
    },
    {
      files: ['apps/share/**', 'packages/**'],
      rules: {
        'tamery/no-restricted-react-apis': ['error', compilerReactApis],
      },
    },
    {
      files: ['apps/cli/src/**'],
      rules: {
        'no-restricted-properties': [
          'error',
          ...committedTests,
          {
            message:
              'Machine code desktop bundles stays runtime-neutral: serve with `srvx`.',
            object: 'Bun',
            property: 'serve',
          },
        ],
      },
    },
    {
      files: ['apps/docs/**'],
      rules: {
        'tailwindcss/no-restricted-classes': [
          'error',
          { patterns: restrictedClasses },
        ],
      },
    },
  ],
  rules: {
    // oxlint-disable-next-line tamery/no-comments
    // react-compiler memoizes context values; manual useMemo is redundant here.
    'react/jsx-no-constructed-context-values': 'off',

    'shadcn/no-arbitrary-values': [
      'error',
      { allow: ['layout', 'motion', 'stroke-[1.5]'] },
    ],
    'shadcn/no-inline-styles': [
      'error',
      {
        contracts: [
          // oxlint-disable-next-line tamery/no-comments
          // Motion drives these through MotionValues; a class cannot.
          {
            allow: ['opacity', 'rotateX', 'scale', 'translateY'],
            pattern: '^motion\\.',
          },
        ],
      },
    ],
    'shadcn/no-raw-colors': ['error', { allow: ['fill-none'] }],
    'shadcn/no-restyle': [
      'error',
      {
        allow: callSiteClasses,
        contracts: [
          { allow: [...callSiteClasses, 'shape'], pattern: '^Skeleton$' },
          { allow: [...callSiteClasses, 'color'], pattern: '^Spinner$' },
          {
            allow: [...callSiteClasses, 'color', 'typography'],
            pattern: '^(NumberFlow|ElapsedSeconds)$',
          },
          {
            allow: [...callSiteClasses, 'spacing'],
            pattern:
              '^(InputGroupTextarea|MessageScrollerContent|MessageScrollerViewport|ResizableGroup|SidebarContent|SidebarMenu)$',
          },
          { allow: [...callSiteClasses, 'divide-y'], pattern: '^Form$' },
          {
            allow: [
              ...callSiteClasses,
              'color',
              'shape',
              'spacing',
              'typography',
            ],
            pattern:
              '^(CommandPrimitive|DropdownMenuTrigger$|ScrollArea$|TooltipTrigger$)',
          },
          // oxlint-disable-next-line tamery/no-comments
          // AppContextMenu wraps a complete content element in ContextMenuTrigger, a passthrough that owns no surface, so the element keeps its own effects too.
          {
            allow: [
              ...callSiteClasses,
              'color',
              'effects',
              'shape',
              'spacing',
              'typography',
            ],
            pattern: '^ContextMenuTrigger$',
          },
        ],
      },
    ],
    'shadcn/no-unknown-classes': ['error', { allow: ['ph-no-capture'] }],
    'shadcn/require-static-classes': 'error',

    'tailwindcss/consistent-variant-order': 'error',
    'tailwindcss/enforce-canonical': 'error',
    'tailwindcss/enforce-consistent-important-position': 'error',
    'tailwindcss/enforce-consistent-line-wrapping': 'off',

    // oxlint-disable-next-line tamery/no-comments
    // oxfmt sortTailwindcss is the source of truth; this plugin's order disagrees.
    'tailwindcss/enforce-sort-order': 'off',

    'tailwindcss/no-conflicting-classes': 'error',
    'tailwindcss/no-deprecated-classes': 'error',
    'tailwindcss/no-duplicate-classes': 'error',
    'tailwindcss/no-unknown-classes': [
      'error',
      {
        allowlist: [
          'ph-no-capture',
          'toaster',
          'typography',
          'typography-disabled',
          'bg-fd-secondary',
          'text-fd-secondary-foreground',
          'text-fd-muted-foreground',
          'fd-scroll-container',
          'placeholder:text-fd-muted-foreground',
          'text-fd-primary',
          'text-fd-error',
          'bg-fd-overlay',
          'animate-fd-fade-in',
          'animate-fd-fade-out',
          'bg-fd-card',
          'text-fd-card-foreground',
          'animate-fd-dialog-in',
          'animate-fd-dialog-out',
          'text-fd-muted-foreground/80',
          'focus-visible:ring-fd-ring',
        ],
      },
    ],
    'tailwindcss/no-restricted-classes': [
      'error',
      { patterns: [...restrictedClasses, cursorPointer] },
    ],
    'tailwindcss/no-unnecessary-arbitrary-value': 'error',

    'no-restricted-properties': ['error', ...committedTests],

    'no-restricted-imports': [
      'error',
      { paths: restrictedImports, patterns: restrictedImportPatterns },
    ],

    'tamery/no-comments': 'error',
    'tamery/no-export-all': 'error',
    'tamery/no-generic-file-names': 'error',
    'tamery/no-restricted-react-apis': ['error', { forwardRef }],
  },
  settings: {
    'react-hooks': { additionalEffectHooks: '(useMountedEffect)' },
    shadcn: {
      ignoreImports: '^@tamery/ui/components/(brand|icons)/',
      ui: '@tamery/ui/components',
    },
    tailwindcss: { entryPoint: 'packages/ui/src/styles/globals.css' },
  },
})
