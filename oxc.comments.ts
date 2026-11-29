const DIRECTIVE =
  /^[*/\s]*(?:oxlint-|eslint-|biome-ignore|@ts-(?:expect-error|ignore|nocheck)|[#@]__PURE__|@vite-ignore|<reference )/u

const noComments = {
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type !== 'Shebang' && !DIRECTIVE.test(comment.value)) {
            context.report({
              loc: comment.loc,
              message:
                'Comments are forbidden. Keep one only when it warns about a constraint the code cannot show, behind `// oxlint-disable-next-line tamery/no-comments`.',
            })
          }
        }
      },
    }
  },
}

export default {
  meta: { name: 'tamery' },
  rules: { 'no-comments': noComments },
}
