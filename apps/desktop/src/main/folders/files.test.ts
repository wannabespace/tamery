import { afterAll, beforeEach, expect, test } from 'bun:test'
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { Effect } from 'effect'

import { FolderFailed } from '../errors'
import type { Access, Allow, Folder } from './files'
import { files } from './files'

const home = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
const root = path.join(home, 'project')
const at = (name: string) => path.join(root, name)

const trashed: string[] = []
const access: Access = {
  allow: () => Effect.succeed(false),
  confirm: () => Effect.void,
  trash: (file) =>
    Effect.promise(async () => {
      trashed.push(file)
      await rm(file)
    }),
}
let folder: Folder

const create = (file: string) =>
  files.edit(folder, { newText: 'new', oldText: null, path: file }, access)

const read = (file: string, allow = access.allow) =>
  files.read(folder, { line: 1, path: file }, { allow })

const failure = (effect: Effect.Effect<unknown, { message: string }>) =>
  Effect.runPromise(Effect.flip(effect)).then(({ message }) => message)

beforeEach(async () => {
  trashed.length = 0
  await rm(home, { force: true, recursive: true })
  await Promise.all(
    ['src', '.git', 'node_modules/lib', 'Node_Modules/lib'].map((name) =>
      mkdir(at(name), { recursive: true })
    )
  )
  await writeFile(path.join(home, 'outside.ts'), 'export const secret = 1\n')
  await writeFile(at('src/orders.ts'), 'const a = 1\nconst b = 2\nsecret\n')
  await writeFile(at('src/env.ts'), 'export const env = 1\n')
  await Promise.all(
    [
      '.env',
      'prod.env',
      'config.env.local',
      'id_rsa',
      'ID_ED25519',
      'credentials.json',
      'secrets.yaml',
      'deploy.ppk',
      '.git/config',
      'node_modules/lib/index.js',
      'Node_Modules/lib/index.js',
    ].map((name) => writeFile(at(name), 'secret'))
  )
  await writeFile(at('logo.png'), Buffer.from([0x89, 0x50, 0xff, 0x00]))
  await symlink(home, at('up'))
  await symlink(path.join(home, 'outside.ts'), at('linked.ts'))
  await symlink(path.join(home, 'missing.ts'), at('dangling.ts'))
  await symlink(at('.env'), at('config.txt'))
  folder = await Effect.runPromise(files.identify(root))
})

afterAll(() => rm(home, { force: true, recursive: true }))

test.each([
  '.env',
  'prod.env',
  'config.env.local',
  'id_rsa',
  'ID_ED25519',
  'credentials.json',
  'secrets.yaml',
  'deploy.ppk',
  'config.txt',
  '.git/hooks/pre-commit',
  '~/.ssh/id_ed25519',
  'notes.txt:secret',
  'CON',
  'nul.txt',
  'trailing.',
])('%s is off-limits, never asked about', async (file) => {
  const asked: string[] = []
  const allow: Allow = (outside) => Effect.sync(() => asked.push(outside) > 0)
  expect(await failure(read(file, allow))).toContain('off-limits')
  expect(
    await failure(
      files.edit(
        folder,
        { newText: 'x', oldText: null, path: file },
        { ...access, allow }
      )
    )
  ).toContain('off-limits')
  expect(asked).toEqual([])
})

test.each([
  '../outside.ts',
  'src/../../outside.ts',
  'up/outside.ts',
  'linked.ts',
  path.join(home, 'outside.ts'),
])('%s outside the folder needs the user', async (file) => {
  expect(await failure(read(file))).toContain('did not allow')
  expect(await failure(create(file))).toContain('did not allow')
  const asked: string[][] = []
  const { text } = await Effect.runPromise(
    read(file, (outside, named) =>
      Effect.sync(() => asked.push([outside, named]) > 0)
    )
  )
  expect(text).toBe('export const secret = 1\n')
  expect(asked).toEqual([[home, path.join(home, 'outside.ts')]])
})

test('an allowed folder outside is listed by absolute path', async () => {
  const listed = await Effect.runPromise(
    files.list(
      folder,
      { contains: 'outside', folder: home },
      { allow: () => Effect.succeed(true) }
    )
  )
  expect(listed.files).toEqual([path.join(home, 'outside.ts')])
})

test('a file goes to the trash after the confirmation, a folder never', async () => {
  await Effect.runPromise(
    files.delete(folder, { path: 'src/orders.ts' }, access)
  )
  expect(trashed).toEqual([at('src/orders.ts')])
  expect(
    await failure(files.delete(folder, { path: 'src' }, access))
  ).toContain('never a folder')
})

test('deleting a link removes the link, never the file it points to', async () => {
  await Effect.runPromise(files.delete(folder, { path: 'linked.ts' }, access))
  expect(trashed).toEqual([at('linked.ts')])
  expect(await Bun.file(path.join(home, 'outside.ts')).exists()).toBe(true)
})

test('a change the user declines in the confirmation touches nothing', async () => {
  const declined: Access = {
    ...access,
    confirm: () => Effect.fail(new FolderFailed({ message: 'declined' })),
  }
  expect(
    await failure(files.delete(folder, { path: 'src/orders.ts' }, declined))
  ).toBe('declined')
  expect(
    await failure(
      files.edit(
        folder,
        { newText: 'x', oldText: 'secret', path: 'src/orders.ts' },
        declined
      )
    )
  ).toBe('declined')
  expect(await readFile(at('src/orders.ts'), 'utf-8')).toContain('secret')
  expect(trashed).toEqual([])
})

test('listing and searching keep to the folder: no hidden, generated, secret or linked file', async () => {
  const listed = await Effect.runPromise(
    files.list(folder, { contains: null, folder: null }, access)
  )
  expect(listed.files.toSorted()).toEqual([
    'logo.png',
    'src/env.ts',
    'src/orders.ts',
  ])
  expect(
    await Effect.runPromise(
      files.search(
        folder,
        { contains: null, folder: null, text: 'SECRET' },
        access
      )
    )
  ).toEqual({
    matches: [{ line: 3, path: 'src/orders.ts', text: 'secret' }],
    truncated: false,
  })
})

test('a file is read from the asked line', async () => {
  expect(
    await Effect.runPromise(
      files.read(folder, { line: 2, path: 'src/orders.ts' }, access)
    )
  ).toEqual({ text: 'const b = 2\nsecret\n', truncated: false })
})

test('a file that is not UTF-8 text is never read, so never rewritten', async () => {
  expect(await failure(read('logo.png'))).toContain('text file')
})

test('a file hard-linked to one outside the folder is never read or changed', async () => {
  await link(path.join(home, 'outside.ts'), at('src/hard.ts'))
  expect(await failure(read('src/hard.ts'))).toContain('hard links')
  expect(
    await failure(
      files.edit(
        folder,
        { newText: 'x', oldText: 'secret', path: 'src/hard.ts' },
        access
      )
    )
  ).toContain('hard links')
  expect(await readFile(path.join(home, 'outside.ts'), 'utf-8')).toBe(
    'export const secret = 1\n'
  )
})

test('a folder swapped for a link or another folder after the pick is refused', async () => {
  await rename(root, path.join(home, 'picked'))
  await symlink(home, root)
  expect(await failure(read('outside.ts'))).toContain('moved or replaced')
  await rm(root)
  await mkdir(root)
  await writeFile(at('a.txt'), 'a')
  expect(await failure(read('a.txt'))).toContain('moved or replaced')
})

test('an edit changes one exact match, keeping $ and the line endings of the file', async () => {
  await writeFile(at('crlf.txt'), 'one\r\ntwo\r\nthree\r\n')
  await Effect.runPromise(
    files.edit(
      folder,
      { newText: 'two $&\nand', oldText: 'two\nthree', path: 'crlf.txt' },
      access
    )
  )
  expect(await readFile(at('crlf.txt'), 'utf-8')).toBe(
    'one\r\ntwo $&\r\nand\r\n'
  )
})

test('edits of one file at once all land', async () => {
  await writeFile(at('a.txt'), 'one\ntwo\n')
  await Effect.runPromise(
    Effect.all(
      [
        files.edit(
          folder,
          { newText: 'ONE', oldText: 'one', path: 'a.txt' },
          access
        ),
        files.edit(
          folder,
          { newText: 'TWO', oldText: 'two', path: 'a.txt' },
          access
        ),
      ],
      { concurrency: 'unbounded' }
    )
  )
  expect(await readFile(at('a.txt'), 'utf-8')).toBe('ONE\nTWO\n')
})

test.each(['const', 'missing', ''])(
  'an edit whose text matches twice, never or is empty changes nothing: %p',
  async (oldText) => {
    expect(
      await failure(
        files.edit(
          folder,
          { newText: 'x', oldText, path: 'src/orders.ts' },
          access
        )
      )
    ).toContain('exactly once')
  }
)

test('nothing over 1 MB is written', async () => {
  expect(
    await failure(
      files.edit(
        folder,
        {
          newText: 'x'.repeat(1024 * 1024 + 1),
          oldText: null,
          path: 'big.txt',
        },
        access
      )
    )
  ).toContain('up to 1 MB')
})

test('a new file makes its folders and never replaces a file or follows a link out', async () => {
  await Effect.runPromise(create('migrations/new/1.sql'))

  expect(await readFile(at('migrations/new/1.sql'), 'utf-8')).toBe('new')
  expect(await failure(create('src/orders.ts'))).toContain('already')
  expect(await failure(create('dangling.ts'))).toContain('already')
  expect(await Bun.file(path.join(home, 'missing.ts')).exists()).toBe(false)
})

test('a folder that is gone says so', async () => {
  await rm(root, { recursive: true })
  expect(
    await failure(files.list(folder, { contains: null, folder: null }, access))
  ).toContain('no longer there')
})
