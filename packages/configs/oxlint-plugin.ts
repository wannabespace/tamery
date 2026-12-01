const DIRECTIVE =
  /^[*/\s]*(?:oxlint-|eslint-|biome-ignore|@ts-(?:expect-error|ignore|nocheck)|[#@]__PURE__|@vite-ignore|<reference )/u

const WARNING =
  /^[*/\s]*WARN\((?:cast|contract|engine|race|security|sync)\): (?<text>.+)$/su

const WARNING_MAX_LENGTH = 160

const DISABLES_NO_COMMENTS = /(?:oxlint|eslint)-disable.*tamery\/no-comments/su

const REJECTED =
  'Delete this comment: rename or restructure until the code says it. Keep one only when an innocent edit would break something the code cannot show, as `WARN(<kind>): <one sentence>` with kind engine (database, runtime, platform or library behaviour), race (concurrency, ordering, locks, interruption), sync (names the other place that must change with this), security, contract (what callers must honour that types cannot express) or cast (why a type escape is safe).'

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
                  'Do not disable `tamery/no-comments`: delete the comment or write it as one `WARN(<kind>): …`.',
              })
              continue
            }
            if (comment.type === 'Shebang' || DIRECTIVE.test(comment.value)) {
              continue
            }
            const text = WARNING.exec(comment.value)
              ?.groups.text.replaceAll(/\s*\n\s*\*?\s*/gu, ' ')
              .trim()
            if (!text) {
              context.report({ loc: comment.loc, message: REJECTED })
            } else if (text.length > WARNING_MAX_LENGTH) {
              context.report({
                loc: comment.loc,
                message: `A warning is one sentence of at most ${WARNING_MAX_LENGTH} characters (this one has ${text.length}): keep only the trap, or delete it.`,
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
