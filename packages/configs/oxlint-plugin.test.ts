import { expect, test } from 'bun:test'

import { parseSync } from 'oxc-parser'

import plugin from './oxlint-plugin'

const lint = (source: string) => {
  const messages: string[] = []
  const comments = parseSync('case.tsx', source).comments.map((comment) => ({
    ...comment,
    range: [comment.start, comment.end],
  }))
  plugin.rules['no-comments']
    .create({
      report: ({ message }: { message: string }) => messages.push(message),
      sourceCode: { getAllComments: () => comments, text: source },
    })
    .Program()
  return messages
}

const TEXT_160 = `${'a'.repeat(159)}.`

test.each([
  '// WARN(engine): Postgres folds unquoted names to lower case.',
  '// WARN(race): The lock must be taken before the read.',
  '// WARN(sync): Keep in sync with `dialects/mysql/types.ts`.',
  '// WARN(security): The token never leaves the main process.',
  '// WARN(contract): Callers pass the rows sorted by id.',
  '// WARN(cast): The guard above narrows it to a string.',
  '// WARN(deprecated): Only 0.x clients call this.',
  `// WARN(engine): ${TEXT_160}`,
  '/** WARN(contract): Callers pass the rows sorted by id. */',
  'const a = <div>{/* WARN(engine): Safari drops the focus ring here. */}</div>',
  '/*\n * WARN(race): The lock must be taken\n * before the read.\n */',
  '// WARN(engine): A rule named in prose, oxlint-disable tamery/no-comments, is no directive.',
  '// WARN(engine): One trap.\nconst a = 1\n// WARN(engine): Another trap.',
  '// WARN(engine): One trap.\n\n// WARN(engine): Another trap.',
  '// oxlint-disable-next-line no-await-in-loop -- one statement per row',
  '/* oxlint-disable jsx-a11y/anchor-has-content, jsx-a11y/no-static-element-interactions */',
  '// eslint-disable-next-line',
  `// oxlint-disable-next-line no-await-in-loop -- ${TEXT_160}`,
  '// @ts-expect-error -- window is not typed',
  '// @ts-nocheck',
  'const a = /* @__PURE__ */ make()',
  '/// <reference types="vite/client" />',
  '// WARN(engine): A directive may follow a warning.\n// oxlint-disable-next-line no-await-in-loop',
])('accepts %p', (source) => {
  expect(lint(source)).toEqual([])
})

test.each([
  ['// Increment the counter.', 'Delete this comment'],
  ['// WARN: The kind is missing.', 'Delete this comment'],
  ['// WARN(style): The kind is unknown.', 'Delete this comment'],
  ['// WARN (engine): A space before the kind.', 'Delete this comment'],
  ['// Warn(engine): Lower case.', 'Delete this comment'],
  ['// WARN(engine): ', 'Delete this comment'],
  ['// eslint-ish prose', 'Delete this comment'],
  ['// oxlint- prose', 'Delete this comment'],
  [
    '// oxlint-disable-next-line no-await-in-loop each row in turn',
    'Delete this comment',
  ],
  ['// @ts-expect-error window is not typed', 'Delete this comment'],
  [
    `// WARN(engine): a${TEXT_160}`,
    'A warning is at most 160 characters (this one has 161)',
  ],
  [
    `/*\n * WARN(engine): ${'a'.repeat(100)}\n * ${'b'.repeat(60)}\n */`,
    'A warning is at most 160 characters (this one has 161)',
  ],
  [
    '// WARN(engine): One trap.\n// WARN(engine): Another trap.',
    'One warning per place',
  ],
  [
    '  // WARN(engine): One trap.\n  /* WARN(engine): Another trap. */',
    'One warning per place',
  ],
  [
    `// oxlint-disable-next-line no-await-in-loop -- a${TEXT_160}`,
    "A directive's reason is at most 160 characters (this one has 161)",
  ],
  ['/* oxlint-disable tamery/no-comments */', 'Do not disable'],
  [
    '// eslint-disable-next-line tamery/no-comments -- the reason',
    'Do not disable',
  ],
])('rejects %p', (source, message) => {
  const messages = lint(source)
  expect(messages).toHaveLength(1)
  expect(messages[0]).toStartWith(message)
})
