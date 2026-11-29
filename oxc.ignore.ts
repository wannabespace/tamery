export const ignorePatterns = [
  '.agents/**',
  '.claude/**',
  '.github/**',
  '**/migrations/**',
  '**/routeTree.gen.ts',
  // oxlint-disable-next-line tamery/no-comments
  // The presets skip every `codegen` dir as generated output; ours is source.
  '!**/codegen',
]
