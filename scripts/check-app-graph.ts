import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { parseSync } from 'oxc-parser'
import type { Node, Program, StaticImport } from 'oxc-parser'

const root = path.join(import.meta.dirname, '..')
const src = path.join(root, 'apps/app/src')
const routes = path.join(src, 'routes')
const DATABASE = path.join(src, 'lib/database.ts')
const ZOD = 'zod'
const APP_SRC = /^.*\/apps\/[^/]+\/src(?=\/)/u
const MONACO = /^(?:monaco-editor|@tamery\/monaco)(?:\/|$)/u
const SCRIPT = /\.[cm]?[jt]sx?$/u
const SERVER_PACKAGE = /^@tamery\/(?:api|db)(?:\/|$)/u
// WARN(contract): Only the api and the proxy (legacy oRPC error codes) may depend on @tamery/api; every client bundles @tamery/api-contract.
const API_DEPENDENTS = new Set(['api', 'proxy'])
const CANDIDATES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
const TYPE_KEYS = new Set([
  'returnType',
  'superTypeArguments',
  'typeAnnotation',
  'typeArguments',
  'typeParameters',
])
const VITE_CONFIG_SPLIT_OPTIONS = new Set([
  'component',
  'errorComponent',
  'loader',
  'notFoundComponent',
  'pendingComponent',
])

const workspacePackages = new Map(
  readdirSync(path.join(root, 'packages')).map((name) => {
    const dir = path.join(root, 'packages', name)
    const manifest = JSON.parse(
      readFileSync(path.join(dir, 'package.json'), 'utf-8')
    ) as { exports?: Record<string, string>; name: string }
    return [manifest.name, { dir, exports: manifest.exports ?? {} }] as const
  })
)

const findFile = (base: string) =>
  CANDIDATES.map((suffix) => base + suffix).find(
    (file) => existsSync(file) && statSync(file).isFile()
  ) ?? null

const resolveWorkspace = (specifier: string) => {
  const [scope, name, ...rest] = specifier.split('/')
  const workspace = workspacePackages.get(`${scope}/${name}`)
  if (!workspace) {
    return null
  }
  const subpath = ['.', ...rest].join('/')
  for (const [key, target] of Object.entries(workspace.exports)) {
    const [prefix = '', suffix = ''] = key.split('*')
    if (key === subpath) {
      return findFile(path.join(workspace.dir, target))
    }
    if (
      key.includes('*') &&
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix)
    ) {
      const match = subpath.slice(prefix.length, subpath.length - suffix.length)
      return findFile(path.join(workspace.dir, target.replace('*', match)))
    }
  }
  return findFile(path.join(workspace.dir, subpath))
}

const resolve = (specifier: string, from: string) => {
  if (specifier.startsWith('.')) {
    return findFile(path.resolve(path.dirname(from), specifier))
  }
  if (specifier.startsWith('~/')) {
    const appSrc = APP_SRC.exec(from)?.[0]
    return appSrc ? findFile(path.join(appSrc, specifier.slice(2))) : null
  }
  return specifier.startsWith('@tamery/') ? resolveWorkspace(specifier) : null
}

const referencedNames = (node: unknown, names = new Set<string>()) => {
  if (Array.isArray(node)) {
    for (const child of node) {
      referencedNames(child, names)
    }
    return names
  }
  if (!node || typeof node !== 'object') {
    return names
  }
  const current = node as Node & Record<string, unknown>
  if (current.type === 'Identifier' || current.type === 'JSXIdentifier') {
    names.add(current.name as string)
  }
  if (
    current.type === 'Property' &&
    current.key.type === 'Identifier' &&
    VITE_CONFIG_SPLIT_OPTIONS.has(current.key.name)
  ) {
    return names
  }
  for (const [key, child] of Object.entries(current)) {
    if (!TYPE_KEYS.has(key)) {
      referencedNames(child, names)
    }
  }
  return names
}

const declaredNames = (statement: Node) => {
  if (statement.type === 'VariableDeclaration') {
    return statement.declarations.flatMap((declarator) => [
      ...referencedNames(declarator.id),
    ])
  }
  if (
    (statement.type === 'FunctionDeclaration' ||
      statement.type === 'ClassDeclaration') &&
    statement.id
  ) {
    return [statement.id.name]
  }
  return []
}

const eagerRouteImports = (program: Program, imports: StaticImport[]) => {
  const declarations = new Map<string, Set<string>>()
  const live = new Set<string>()
  for (const statement of program.body) {
    if (
      statement.type === 'ImportDeclaration' ||
      statement.type.startsWith('TS')
    ) {
      continue
    }
    const exported = statement.type.startsWith('Export')
    const declaration =
      statement.type === 'ExportNamedDeclaration' && statement.declaration
        ? statement.declaration
        : statement
    const names = declaredNames(declaration)
    const references = referencedNames(declaration)
    if (exported || names.length === 0) {
      for (const name of references) {
        live.add(name)
      }
    }
    for (const name of names) {
      declarations.set(name, references)
    }
  }
  for (const name of live) {
    for (const reference of declarations.get(name) ?? []) {
      live.add(reference)
    }
  }
  return imports.filter(
    ({ entries }) =>
      entries.length === 0 ||
      entries.some(
        ({ isType, localName }) => !isType && live.has(localName.value)
      )
  )
}

const staticImports = (file: string, splitRoutes: boolean) => {
  const { module, program } = parseSync(file, readFileSync(file, 'utf-8'))
  const imports = module.staticImports.filter(
    ({ entries }) =>
      entries.length === 0 || entries.some(({ isType }) => !isType)
  )
  const eager =
    splitRoutes && file.startsWith(routes)
      ? eagerRouteImports(program, imports)
      : imports
  return [
    ...eager.map(({ moduleRequest }) => moduleRequest.value),
    ...module.staticExports.flatMap(({ entries }) =>
      entries.flatMap(({ isType, moduleRequest }) =>
        moduleRequest && !isType ? [moduleRequest.value] : []
      )
    ),
  ].filter((specifier) => !specifier.includes('?'))
}

const findPath = (
  starts: string[],
  isTarget: (specifier: string, file: string | null) => boolean,
  splitRoutes: boolean
) => {
  const parents = new Map<string, string | null>(
    starts.map((start) => [start, null])
  )
  const queue = [...starts]
  for (const file of queue) {
    for (const specifier of staticImports(file, splitRoutes)) {
      const target = resolve(specifier, file)
      if (isTarget(specifier, target)) {
        const chain = [specifier]
        for (
          let step = parents.has(file) ? file : null;
          step;
          step = parents.get(step) ?? null
        ) {
          chain.unshift(path.relative(root, step))
        }
        return chain.join(' → ')
      }
      if (target && SCRIPT.test(target) && !parents.has(target)) {
        parents.set(target, file)
        queue.push(target)
      }
    }
  }
  return null
}

const isMonaco = (specifier: string) => MONACO.test(specifier)

const startupProblems = ['main.tsx', 'routeTree.gen.ts'].flatMap((entry) => {
  const chain = findPath(
    [path.join(src, entry)],
    (specifier, file) => isMonaco(specifier) || file === DATABASE,
    true
  )
  return chain
    ? [`first paint statically reaches Monaco or lib/database: ${chain}`]
    : []
})

const layoutProblems = [...new Bun.Glob('**/_*.tsx').scanSync(routes)].flatMap(
  (layout) => {
    const chain = findPath([path.join(routes, layout)], isMonaco, false)
    return chain ? [`a layout statically reaches Monaco: ${chain}`] : []
  }
)

const entryProblems = staticImports(path.join(src, 'entry.ts'), false)
  .filter((specifier) => specifier !== ZOD)
  .map(
    (specifier) =>
      `apps/app/src/entry.ts statically imports ${specifier}; only ${ZOD} may run before z.config()`
  )

const contractChain = findPath(
  [path.join(root, 'packages/api-contract/rpcs.ts')],
  (specifier, file) =>
    SERVER_PACKAGE.test(specifier) ||
    (file?.startsWith(path.join(root, 'apps')) ?? false),
  false
)
const contractProblems = contractChain
  ? [`the API contract reaches server code: ${contractChain}`]
  : []

const apiClientProblems = readdirSync(path.join(root, 'apps'))
  .filter((app) => !API_DEPENDENTS.has(app))
  .flatMap((app) => {
    const manifest = path.join(root, 'apps', app, 'package.json')
    if (!existsSync(manifest)) {
      return []
    }
    const { dependencies, devDependencies } = JSON.parse(
      readFileSync(manifest, 'utf-8')
    ) as Record<'dependencies' | 'devDependencies', Record<string, string>>
    return '@tamery/api' in { ...dependencies, ...devDependencies }
      ? [
          `apps/${app} depends on @tamery/api: import contracts from @tamery/api-contract`,
        ]
      : []
  })

const problems = [
  ...startupProblems,
  ...layoutProblems,
  ...entryProblems,
  ...contractProblems,
  ...apiClientProblems,
]

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`)
  process.exitCode = 1
}
