const DIRECTIVE =
  /^[*/\s]*(?:oxlint-|eslint-|biome-ignore|@ts-(?:expect-error|ignore|nocheck)|[#@]__PURE__|@vite-ignore|<reference )/u

const GENERIC_FILE_NAMES = new Set([
  'common',
  'helpers',
  'lib',
  'module',
  'shared',
])

const CONNECTION_ROUTE = /^\/_protected\/connection(?:\/|$)/u

const DISABLE = /(?:oxlint|eslint)-disable/u

const isWarning = (value) =>
  value
    .split('\n')
    .map((line) => line.replace(/^[*/\s]*/u, ''))
    .find((line) => line !== '')
    ?.startsWith('WARN:') ?? false

const disablesNoComments = (value) => {
  const [rules] = value.split(' -- ')
  return DISABLE.test(rules) && rules.includes('tamery/no-comments')
}

const noComments = {
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (disablesNoComments(comment.value)) {
            context.report({
              loc: comment.loc,
              message:
                'Do not disable `tamery/no-comments`: write the warning as one comment starting with `WARN:`.',
            })
          } else if (
            comment.type !== 'Shebang' &&
            !DIRECTIVE.test(comment.value) &&
            !isWarning(comment.value)
          ) {
            context.report({
              loc: comment.loc,
              message:
                'Comments are forbidden. Keep one only when it warns about a constraint the code cannot show, as one comment starting with `WARN:`.',
            })
          }
        }
      },
    }
  },
}

const noExportAll = {
  create(context) {
    return {
      ExportAllDeclaration(node) {
        context.report({
          message: 'No `export *`: re-export by name.',
          node,
        })
      },
    }
  },
}

const noGenericFileNames = {
  create(context) {
    return {
      Program(node) {
        const [name] = context.filename.split('/').at(-1).split('.')
        if (GENERIC_FILE_NAMES.has(name)) {
          context.report({
            message: `Name the file after its subject, never \`${name}\`.`,
            node,
          })
        }
      },
    }
  },
}

const noImportMetaGlob = {
  create(context) {
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'MetaProperty' &&
          node.object.meta.name === 'import' &&
          node.property.name === 'glob'
        ) {
          context.report({
            message:
              'No `import.meta.glob` registries: import a feature from its module file where it renders or runs.',
            node,
          })
        }
      },
    }
  },
}

const noConnectionRouteApi = {
  create(context) {
    return {
      CallExpression(node) {
        const [route] = node.arguments
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'getRouteApi' &&
          route?.type === 'Literal' &&
          CONNECTION_ROUTE.test(route.value)
        ) {
          context.report({
            message:
              'Read connection and tab route context through `~/core/connection/route`.',
            node,
          })
        }
      },
    }
  },
}

const noUnnamedService = {
  create(context) {
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'YieldExpression' &&
          node.object.delegate &&
          node.object.argument.type === 'Identifier'
        ) {
          context.report({
            message:
              'Name the service first: `const x = yield* X`, then `x.method(…)` (`effect.md` → Services).',
            node,
          })
        }
      },
    }
  },
}

const noRestrictedReactApis = {
  meta: {
    schema: [{ additionalProperties: { type: 'string' }, type: 'object' }],
  },
  create(context) {
    const [messages] = context.options
    const namespaces = new Set()
    const report = (node, name) => {
      if (Object.hasOwn(messages, name)) {
        context.report({ message: messages[name], node })
      }
    }
    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react') {
          return
        }
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportSpecifier') {
            report(specifier, specifier.imported.name)
          } else {
            namespaces.add(specifier.local.name)
          }
        }
      },
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          namespaces.has(node.object.name)
        ) {
          report(node, node.property.name)
        }
      },
    }
  },
}

export default {
  meta: { name: 'tamery' },
  rules: {
    'no-comments': noComments,
    'no-connection-route-api': noConnectionRouteApi,
    'no-export-all': noExportAll,
    'no-generic-file-names': noGenericFileNames,
    'no-import-meta-glob': noImportMetaGlob,
    'no-restricted-react-apis': noRestrictedReactApis,
    'no-unnamed-service': noUnnamedService,
  },
}
