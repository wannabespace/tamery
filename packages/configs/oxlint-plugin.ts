const ALLOWED =
  /^[*/\s]*(?:WARN:|oxlint-|eslint-|biome-ignore|@ts-(?:expect-error|ignore|nocheck)|[#@]__PURE__|@vite-ignore|<reference )/u

const DISABLES_NO_COMMENTS = /(?:oxlint|eslint)-disable.*tamery\/no-comments/su

export default {
  meta: { name: 'tamery' },
  rules: {
    'no-comments': {
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments()) {
            if (DISABLES_NO_COMMENTS.test(comment.value.split(' -- ')[0])) {
              context.report({
                loc: comment.loc,
                message:
                  'Do not disable `tamery/no-comments`: write the warning as one comment starting with `WARN:`.',
              })
            } else if (
              comment.type !== 'Shebang' &&
              !ALLOWED.test(comment.value)
            ) {
              context.report({
                loc: comment.loc,
                message:
                  'Comments are forbidden. Keep one only when it warns about a constraint the code cannot show, as one comment starting with `WARN:`.',
              })
            }
          }
        },
      }),
    },
    'no-restricted-syntax': {
      meta: { schema: false },
      create: (context) =>
        Object.fromEntries(
          context.options.map(({ message, selector }) => [
            selector,
            (node) => context.report({ message, node }),
          ])
        ),
    },
  },
}
