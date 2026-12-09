import { defineConfig } from 'oxlint'
import core from 'ultracite/oxlint/core'
import react from 'ultracite/oxlint/react'
import shadcn from 'ultracite/oxlint/shadcn'
import tanstack from 'ultracite/oxlint/tanstack'

const callSiteClasses = [
  'layout',
  'motion',
  'opacity',
  'truncate',
  'focus-ring',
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
  message: "PostHog only through the app's `posthog.ts` facade.",
  regex: '^posthog-js(/|$)',
}

const zodImports = {
  message:
    "Import `z` from 'zod', never a subpath: mixed builds ship zod twice.",
  regex: '^zod/',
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

const reactApi = (name: string, message: string) => ({
  message,
  selector: `ImportDeclaration[source.value='react'] > ImportSpecifier[imported.name='${name}'], MemberExpression[object.name='React'][property.name='${name}']`,
})

const syntax = [
  {
    message: 'No `export *`: re-export by name.',
    selector: 'ExportAllDeclaration',
  },
  {
    message:
      'Name the service first: `const x = yield* X`, then `x.method(…)` (`effect.md` → Services).',
    selector:
      "MemberExpression[object.type='YieldExpression'][object.delegate=true][object.argument.type='Identifier']",
  },
  {
    message: 'Import React as `React`.',
    selector:
      "ImportDeclaration[source.value='react'] > :matches(ImportDefaultSpecifier, ImportNamespaceSpecifier)[local.name!='React']",
  },
  reactApi('forwardRef', forwardRef),
]

const compilerSyntax = [
  ...syntax,
  reactApi('useCallback', memo),
  reactApi('useMemo', memo),
]

const importMetaGlob = {
  message:
    'No `import.meta.glob` registries: import a feature from its module file where it renders or runs.',
  selector: "MemberExpression[object.meta.name='import'][property.name='glob']",
}

const rawForm = {
  message:
    'A form is `useAppForm` + the kit `Form`: a raw `<form>` skips its ⌘↩, blur and error wiring.',
  selector: "JSXOpeningElement[name.name='form']",
}

const connectionRouteApi = {
  message:
    'Read connection and tab route context through `~/core/connection/route`.',
  selector: String.raw`CallExpression[callee.name='getRouteApi'][arguments.0.value=/^\/_protected\/connection(\/|$)/]`,
}

export default defineConfig({
  extends: [core, react, shadcn, tanstack],
  ignorePatterns: [
    ...core.ignorePatterns,
    // WARN(engine): The presets ignore every `codegen` dir as generated output; ours is source.
    '!**/codegen',
  ],
  jsPlugins: ['oxlint-tailwindcss', './packages/configs/oxlint-plugin.ts'],
  overrides: [
    {
      files: ['apps/desktop/src/main/**'],
      rules: { 'unicorn/require-post-message-target-origin': 'off' },
    },
    {
      files: ['apps/mobile/**'],
      rules: {
        // WARN(engine): React Native styles are objects and `StatusBar` takes a string `style`; neither is a Tailwind or DOM style.
        'react/style-prop-object': 'off',
        'shadcn/no-inline-styles': 'off',
      },
    },
    {
      files: ['apps/mobile/*.js', 'apps/mobile/shims/**'],
      rules: {
        // WARN(engine): Metro and Babel load these configs and shims with `require`, never as ES modules.
        'unicorn/no-anonymous-default-export': 'off',
        'unicorn/prefer-module': 'off',
      },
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
      rules: { 'shadcn/no-raw-colors': 'off' },
    },
    {
      files: [
        '**/errors.ts',
        'apps/api/**/permissions.ts',
        'apps/{cli/src/machine,proxy/rpc}/middleware.ts',
        'packages/api-contract/{context,middleware}.ts',
        'packages/shared/errors/*.ts',
      ],
      rules: {
        'max-classes-per-file': 'off',
        'unicorn/throw-new-error': 'off',
      },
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
      files: ['apps/*/src/**/posthog.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { paths: restrictedImports, patterns: [zodImports] },
        ],
      },
    },
    {
      files: [
        'apps/desktop/src/main/mcp/mcp-tools.ts',
        'apps/docs/src/content/collections.ts',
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
        'tamery/no-restricted-syntax': [
          'error',
          ...compilerSyntax,
          importMetaGlob,
          connectionRouteApi,
          rawForm,
        ],
      },
    },
    {
      files: ['apps/app/src/core/connection/route.ts', 'apps/main/**'],
      rules: {
        'tamery/no-restricted-syntax': [
          'error',
          ...compilerSyntax,
          importMetaGlob,
        ],
      },
    },
    {
      files: ['apps/share/**', 'packages/**'],
      rules: { 'tamery/no-restricted-syntax': ['error', ...compilerSyntax] },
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
    {
      files: ['**/{common,helpers,lib,module,shared}.*', '**/{lib,-lib}/**'],
      rules: {
        'tamery/no-restricted-syntax': [
          'error',
          {
            message:
              'Name the file or folder after its subject, never `common`, `helpers`, `lib`, `module` or `shared`.',
            selector: 'Program',
          },
        ],
      },
    },
  ],
  rules: {
    'react/jsx-no-constructed-context-values': 'off',

    'shadcn/no-arbitrary-values': [
      'error',
      { allow: ['layout', 'motion', 'stroke-[1.5]'] },
    ],
    'shadcn/no-inline-styles': [
      'error',
      {
        contracts: [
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

    'tailwindcss/consistent-variant-order': 'error',
    'tailwindcss/enforce-canonical': 'error',
    'tailwindcss/enforce-consistent-important-position': 'error',
    'tailwindcss/no-conflicting-classes': 'error',
    'tailwindcss/no-deprecated-classes': 'error',
    'tailwindcss/no-duplicate-classes': 'error',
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
    'tamery/no-restricted-syntax': ['error', ...syntax],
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
