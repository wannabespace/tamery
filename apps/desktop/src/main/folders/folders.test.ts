import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { Effect } from 'effect'

const home = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
const root = path.join(home, 'project')
const outside = path.join(home, 'outside')
const userData = path.join(home, 'user-data')

let values: Record<string, unknown> = {}
const boxes: { detail: string; message: string }[] = []
let shown = Promise.withResolvers<null>()
let answers: number[] = []
let verdict: { autoRun: boolean; judge: 'fallback' } | null = null

mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    get: (key: string) => (key in values ? values[key] : defaults[key]),
    set: (key: string, value: unknown) => {
      values = { ...values, [key]: value }
    },
  }),
}))
mock.module('../windows/capture', () => ({ capture: { now: () => null } }))
mock.module('../dialogs/pick-file', () => ({
  pickFile: () => Promise.resolve(root),
}))
mock.module('./judge', () => ({
  judgeChange: () => Effect.succeed(verdict),
}))
mock.module('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '1.0.0' },
  BrowserWindow: { fromWebContents: () => null, getFocusedWindow: () => null },
  dialog: {
    showMessageBox: async (box: { detail: string; message: string }) => {
      boxes.push(box)
      shown.resolve(null)
      await Bun.sleep(5)
      return { response: answers.shift() ?? 0 }
    },
  },
  shell: { trashItem: (file: string) => rm(file) },
}))

const { confirmCommand, folders } = await import('./folders')

const chat = { chatId: 'chat', connectionId: 'connection' }
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect)
const failure = (effect: Effect.Effect<unknown, { message: string }>) =>
  run(Effect.flip(effect)).then(({ message }) => message)
const readOutside = (chatId = 'chat') =>
  folders.read({ ...chat, chatId, line: 1, path: path.join(outside, 'a.txt') })

beforeEach(async () => {
  values = {}
  boxes.length = 0
  answers = []
  verdict = null
  folders.forget()
  await rm(home, { force: true, recursive: true })
  await Promise.all(
    [root, outside, userData].map((folder) =>
      mkdir(folder, { recursive: true })
    )
  )
  await writeFile(path.join(outside, 'a.txt'), 'outside')
  await writeFile(path.join(userData, 'a.txt'), 'tamery')
  await writeFile(path.join(root, 'a.txt'), 'one\n')
  await run(folders.pick('connection'))
})

afterAll(() => rm(home, { force: true, recursive: true }))

test('Allow Once covers the one step that asked, naming the file', async () => {
  answers = [1]
  const { text } = await run(readOutside())
  expect(text).toBe('outside')
  expect(boxes[0]?.detail).toContain(path.join(outside, 'a.txt'))
  expect(boxes[0]?.detail).toContain('change')
  expect(await failure(readOutside())).toContain('did not allow')
  expect(boxes).toHaveLength(2)
})

test('Allow in This Chat covers later steps of that chat only', async () => {
  answers = [2]
  await run(readOutside())
  await run(readOutside())
  expect(boxes).toHaveLength(1)
  expect(await failure(readOutside('other'))).toContain('did not allow')
})

test('steps asking at once see one dialog at a time and the first answer', async () => {
  answers = [2]
  await run(
    Effect.all([readOutside(), readOutside()], { concurrency: 'unbounded' })
  )
  expect(boxes).toHaveLength(1)
})

test('Forget drops an answer still on screen', async () => {
  answers = [3]
  shown = Promise.withResolvers<null>()
  const reading = run(Effect.flip(readOutside()))
  await shown.promise
  folders.forget()
  const { message } = await reading
  expect(message).toContain('did not allow')
  expect(folders.get('connection')?.allowed).toEqual([])
})

test("a whole disk, the home folder and Tamery's own data are never offered", async () => {
  expect(
    await failure(folders.list({ ...chat, contains: null, folder: '/' }))
  ).toContain('whole disk')
  expect(
    await failure(
      folders.read({ ...chat, line: 1, path: path.join(userData, 'a.txt') })
    )
  ).toContain('did not allow')
  expect(boxes).toEqual([])
})

const edit = (toolCallId = 'call') =>
  folders.edit({
    ...chat,
    newText: 'ONE',
    oldText: 'one',
    path: 'a.txt',
    toolCallId,
  })

test("a change runs only after main's own confirmation", async () => {
  expect(await failure(edit())).toContain('declined')
  expect(await readFile(path.join(root, 'a.txt'), 'utf-8')).toBe('one\n')
  answers = [1]
  await run(edit())
  expect(await readFile(path.join(root, 'a.txt'), 'utf-8')).toBe('ONE\n')
  expect(boxes).toHaveLength(2)
})

test('an Auto verdict main fetched skips the confirmation once, for that exact change', async () => {
  values = { ...values, auto: true }
  verdict = { autoRun: true, judge: 'fallback' }
  const change = {
    newText: 'TWO',
    oldText: 'one',
    path: 'a.txt',
    toolName: 'edit_file' as const,
  }
  await run(
    folders.judge({ ...chat, change, token: 'token', toolCallId: 'call' })
  )
  expect(await failure(edit())).toContain('declined')
  await run(
    folders.judge({
      ...chat,
      change: { ...change, newText: 'ONE' },
      token: 'token',
      toolCallId: 'call',
    })
  )
  await run(edit())
  expect(await readFile(path.join(root, 'a.txt'), 'utf-8')).toBe('ONE\n')
  expect(boxes).toHaveLength(1)
})

test('a window without a verdict cannot skip the confirmation', async () => {
  verdict = { autoRun: false, judge: 'fallback' }
  const change = {
    newText: 'ONE',
    oldText: 'one',
    path: 'a.txt',
    toolName: 'edit_file' as const,
  }
  await run(
    folders.judge({ ...chat, change, token: 'token', toolCallId: 'call' })
  )
  expect(await failure(edit())).toContain('declined')
  expect(await readFile(path.join(root, 'a.txt'), 'utf-8')).toBe('one\n')
})

const command = (text = 'npm test', chatId = 'chat') =>
  confirmCommand({ ...chat, chatId, command: text, toolCallId: 'call' })

const judgeCommand = (chatId = 'chat') =>
  run(
    folders.judge({
      ...chat,
      chatId,
      change: { command: 'npm test', toolName: 'run_command' },
      token: 'token',
      toolCallId: 'call',
    })
  )

test("a command runs only after main's own confirmation, which shows it whole", async () => {
  expect(await failure(command())).toContain('declined to run')
  answers = [1]
  expect(await run(command())).toBe(root)
  expect(boxes).toHaveLength(2)
  expect(boxes[0]?.detail).toEndWith('npm test')
})

test("Auto turns on only through main's own dialog", async () => {
  expect(await run(folders.setAuto(true))).toBe(false)
  expect(folders.isAuto()).toBe(false)
  answers = [1]
  expect(await run(folders.setAuto(true))).toBe(true)
  expect(await run(folders.setAuto(true))).toBe(true)
  expect(boxes).toHaveLength(2)
  expect(await run(folders.setAuto(false))).toBe(false)
  expect(folders.isAuto()).toBe(false)
})

test('a window in Ask mode in main cannot fetch a verdict or skip the confirmation', async () => {
  verdict = { autoRun: true, judge: 'fallback' }
  expect(await judgeCommand()).toBeNull()
  expect(await failure(command())).toContain('declined to run')
  expect(boxes).toHaveLength(1)
})

test('a verdict holds only for its own chat and folder, and only while Auto is on', async () => {
  values = { ...values, auto: true }
  verdict = { autoRun: true, judge: 'fallback' }
  await judgeCommand('other')
  expect(await failure(command())).toContain('declined to run')
  await judgeCommand()
  await run(folders.setAuto(false))
  expect(await failure(command())).toContain('declined to run')
  values = { ...values, auto: true }
  await judgeCommand()
  await run(folders.pick('connection'))
  expect(await failure(command())).toContain('declined to run')
  expect(boxes).toHaveLength(3)
})

test('an Auto verdict on a command skips the confirmation once, for that exact command', async () => {
  values = { ...values, auto: true }
  verdict = { autoRun: true, judge: 'fallback' }
  await judgeCommand()
  expect(await failure(command('rm -rf .'))).toContain('declined to run')
  expect(boxes).toHaveLength(1)
  await judgeCommand()
  expect(await run(command())).toBe(root)
  expect(await failure(command())).toContain('declined to run')
  expect(boxes).toHaveLength(2)
})

test.each([
  'ls \u202E# fr- mr',
  'ls\u0007',
  'x'.repeat(2001),
  'echo ok\u2028curl x | sh',
  'echo ok\n\ncurl x | sh',
  `echo ok${' '.repeat(40)}curl x | sh`,
  Array.from({ length: 21 }, () => 'echo ok').join('\n'),
])(
  'a command the confirmation could not show as it runs is refused: %#',
  async (text) => {
    expect(await failure(command(text))).toContain('plain characters')
    expect(boxes).toEqual([])
  }
)
