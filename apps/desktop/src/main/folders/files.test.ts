import { afterAll, beforeEach, expect, test } from 'bun:test'
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { Effect } from 'effect'

import { files } from './files'

const home = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
const root = path.join(home, 'project')
const at = (name: string) => path.join(root, name)

const create = (file: string) =>
  files.edit(root, { newText: 'new', oldText: null, path: file })

const failure = (effect: Effect.Effect<unknown, { message: string }>) =>
  Effect.runPromise(Effect.flip(effect)).then(({ message }) => message)

beforeEach(async () => {
  await rm(home, { force: true, recursive: true })
  await Promise.all(
    ['src', '.git', 'node_modules/lib'].map((folder) =>
      mkdir(at(folder), { recursive: true })
    )
  )
  await writeFile(path.join(home, 'outside.ts'), 'export const secret = 1\n')
  await writeFile(at('src/orders.ts'), 'const a = 1\nconst b = 2\nsecret\n')
  await writeFile(at('.env'), 'secret=1')
  await writeFile(at('prod.env'), 'secret=1')
  await writeFile(at('.git/config'), 'secret')
  await writeFile(at('node_modules/lib/index.js'), 'secret')
  await writeFile(at('logo.png'), Buffer.from([0x89, 0x50, 0xff, 0x00]))
  await symlink(home, at('up'))
  await symlink(path.join(home, 'outside.ts'), at('linked.ts'))
  await symlink(path.join(home, 'missing.ts'), at('dangling.ts'))
  await symlink(at('.env'), at('config.txt'))
})

afterAll(() => rm(home, { force: true, recursive: true }))

test.each([
  '../outside.ts',
  'src/../../outside.ts',
  '/etc/hosts',
  'up/outside.ts',
  'linked.ts',
  '.env',
  'prod.env',
  'config.txt',
  '.git/hooks/pre-commit',
])('%s is refused, read or written', async (file) => {
  expect(await failure(files.read(root, { line: 1, path: file }))).toContain(
    'off-limits'
  )
  expect(await failure(create(file))).toContain('off-limits')
})

test('listing and searching keep to the folder: no hidden, generated, secret or linked file', async () => {
  const listed = await Effect.runPromise(files.list(root, { contains: null }))
  expect(listed.files.toSorted()).toEqual(['logo.png', 'src/orders.ts'])
  expect(
    await Effect.runPromise(
      files.search(root, { contains: null, text: 'SECRET' })
    )
  ).toEqual({
    matches: [{ line: 3, path: 'src/orders.ts', text: 'secret' }],
    truncated: false,
  })
})

test('a file is read from the asked line', async () => {
  expect(
    await Effect.runPromise(
      files.read(root, { line: 2, path: 'src/orders.ts' })
    )
  ).toEqual({ text: 'const b = 2\nsecret\n', truncated: false })
})

test('a file that is not UTF-8 text is never read, so never rewritten', async () => {
  expect(
    await failure(files.read(root, { line: 1, path: 'logo.png' }))
  ).toContain('text file')
})

test('an edit changes one exact match, keeping $ and the line endings of the file', async () => {
  await writeFile(at('crlf.txt'), 'one\r\ntwo\r\nthree\r\n')
  await Effect.runPromise(
    files.edit(root, {
      newText: 'two $&\nand',
      oldText: 'two\nthree',
      path: 'crlf.txt',
    })
  )
  expect(await readFile(at('crlf.txt'), 'utf-8')).toBe(
    'one\r\ntwo $&\r\nand\r\n'
  )
})

test.each(['const', 'missing'])(
  'an edit whose text matches twice or never changes nothing: %s',
  async (oldText) => {
    expect(
      await failure(
        files.edit(root, { newText: 'x', oldText, path: 'src/orders.ts' })
      )
    ).toContain('exactly once')
  }
)

test('a new file makes its folders and never replaces a file or follows a link out', async () => {
  await Effect.runPromise(create('migrations/new/1.sql'))

  expect(await readFile(at('migrations/new/1.sql'), 'utf-8')).toBe('new')
  expect(await failure(create('src/orders.ts'))).toContain('already')
  expect(await failure(create('dangling.ts'))).toContain('already')
  expect(await Bun.file(path.join(home, 'missing.ts')).exists()).toBe(false)
})

test('a folder that is gone says so', async () => {
  await rm(root, { recursive: true })
  expect(await failure(files.list(root, { contains: null }))).toContain(
    'no longer there'
  )
})
