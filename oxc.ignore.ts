export const ignorePatterns = [
  '.agents/**',
  '.claude/**',
  '.github/**',
  '**/migrations/**',
  '**/routeTree.gen.ts',
  // WARN: The presets skip every `codegen` dir as generated output; ours is source.
  '!**/codegen',
]
