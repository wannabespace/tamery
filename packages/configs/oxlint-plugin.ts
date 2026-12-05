const KINDS = {
  engine: 'database, runtime, platform or library behaviour',
  race: 'concurrency, ordering, locks, interruption',
  sync: 'names the other place that must change with this',
  security: 'a security invariant',
  contract: 'what callers must honour that types cannot express',
  cast: 'why a type escape is safe',
  deprecated: 'serves only 0.x clients and is deleted after 2027-01',
}

const WARNING = new RegExp(
  String.raw`^[*/\s]*WARN\((?:${Object.keys(KINDS).join('|')})\): (?<text>.+)$`,
  'su'
)

const DIRECTIVE =
  /^[*/\s]*(?:(?:oxlint|eslint)-(?:disable|enable)(?:-next-line|-line)?(?:\s+[\w@/-]+(?:,\s*[\w@/-]+)*)?|@ts-(?:expect-error|ignore|nocheck)|[#@]__PURE__|@vite-ignore|<reference \w+="[^"]*" \/>)(?:\s+--\s+(?<reason>.+?))?[\s*]*$/su

const DISABLES_NO_COMMENTS =
  /^[*/\s]*(?:oxlint|eslint)-disable.*tamery\/no-comments/su

const NEXT_LINE = /^[^\S\n]*\n[^\S\n]*$/u

const MAX_LENGTH = 160

const REJECTED = `Delete this comment: rename or restructure until the code says it. Keep one only when an innocent edit would break something the code cannot show, as \`WARN(<kind>): …\` with kind ${new Intl.ListFormat('en', { type: 'disjunction' }).format(Object.entries(KINDS).map(([kind, meaning]) => `${kind} (${meaning})`))}.`

const flatten = (text) => text.replaceAll(/\s*\n\s*\*?\s*/gu, ' ').trim()

export default {
  meta: { name: 'tamery' },
  rules: {
    'no-comments': {
      create: (context) => ({
        Program() {
          let previous = null
          for (const comment of context.sourceCode.getAllComments()) {
            if (DISABLES_NO_COMMENTS.test(comment.value.split(' -- ')[0])) {
              context.report({
                loc: comment.loc,
                message:
                  'Do not disable `tamery/no-comments`: delete the comment or write it as one `WARN(<kind>): …`.',
              })
              continue
            }
            if (comment.type === 'Shebang') {
              continue
            }
            const directive = DIRECTIVE.exec(comment.value)
            if (directive) {
              const reason = flatten(directive.groups.reason ?? '')
              if (reason.length > MAX_LENGTH) {
                context.report({
                  loc: comment.loc,
                  message: `A directive's reason is at most ${MAX_LENGTH} characters (this one has ${reason.length}): keep only why the rule does not apply here.`,
                })
              }
              continue
            }
            const follows =
              previous !== null &&
              NEXT_LINE.test(
                context.sourceCode.text.slice(
                  previous.range[1],
                  comment.range[0]
                )
              )
            previous = comment
            const text = flatten(WARNING.exec(comment.value)?.groups.text ?? '')
            if (!text) {
              context.report({ loc: comment.loc, message: REJECTED })
            } else if (follows) {
              context.report({
                loc: comment.loc,
                message:
                  'One warning per place: merge it into the comment above, move it to the line it is about, or delete it.',
              })
            } else if (text.length > MAX_LENGTH) {
              context.report({
                loc: comment.loc,
                message: `A warning is at most ${MAX_LENGTH} characters (this one has ${text.length}): keep only the trap, or delete it.`,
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
