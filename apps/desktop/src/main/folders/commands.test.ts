import { afterAll, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { Effect, Exit, Fiber, Scope } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'

const forgotten: string[] = []
mock.module('./folders', () => ({
  confirmCommand: () => Effect.die('unused'),
  forgetVerdict: (toolCallId: string) => forgotten.push(toolCallId),
}))
mock.module('../shell-env', () => ({
  readShellEnv: () => Effect.die('unused'),
}))

const { makeCommands } = await import('./commands')

const root = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
let confirming = Promise.withResolvers<null>()

const scope = await Effect.runPromise(Scope.make())
const commands = await Effect.runPromise(
  makeCommands({
    confirm: () =>
      Effect.promise(() => confirming.promise).pipe(Effect.as(root)),
    env: Effect.succeed(process.env),
    runTime: '1 second',
  }).pipe(Scope.provide(scope))
)

const request = (command: string, toolCallId = 'call') => ({
  chatId: 'chat',
  command,
  connectionId: 'connection',
  toolCallId,
})

const start = (command: string, toolCallId?: string, event?: unknown) =>
  Effect.runFork(
    commands.runCommand(
      request(command, toolCallId),
      event as IpcMainInvokeEvent | undefined
    )
  )

afterAll(async () => {
  await Effect.runPromise(Scope.close(scope, Exit.void))
  await rm(root, { force: true, recursive: true })
})

test('Stop ends a running command and gives back what it printed', async () => {
  confirming = Promise.withResolvers<null>()
  confirming.resolve(null)
  const fiber = start('echo before; sleep 5; echo after')
  await Bun.sleep(300)
  await Effect.runPromise(commands.stopCommand('call'))
  const ended = await Effect.runPromise(Fiber.join(fiber))
  expect(ended).toMatchObject({ exitCode: null, stoppedBy: 'user' })
  expect(ended.output).toBe('before\n')
  expect(forgotten).toContain('call')
})

test('Stop while the confirmation is open never runs the command', async () => {
  confirming = Promise.withResolvers<null>()
  const fiber = start(`touch ${path.join(root, 'ran')}`)
  await Bun.sleep(50)
  await Effect.runPromise(commands.stopCommand('call'))
  confirming.resolve(null)
  const exit = await Effect.runPromise(Fiber.await(fiber))
  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('stopped')
  expect(await Bun.file(path.join(root, 'ran')).exists()).toBe(false)
})

test('a second command under a running call id is refused, never joined', async () => {
  confirming = Promise.withResolvers<null>()
  confirming.resolve(null)
  const first = start('sleep 5', 'same')
  await Bun.sleep(100)
  const second = await Effect.runPromise(
    Effect.flip(commands.runCommand(request('echo hi', 'same')))
  )
  expect(second.message).toContain('still running')
  await Effect.runPromise(commands.stopCommand('same'))
  expect(await Effect.runPromise(Fiber.join(first))).toMatchObject({
    stoppedBy: 'user',
  })
})

test('a command past its run time is stopped and says so', async () => {
  confirming = Promise.withResolvers<null>()
  confirming.resolve(null)
  expect(
    await Effect.runPromise(commands.runCommand(request('echo hi; sleep 5')))
  ).toEqual({
    exitCode: null,
    output: 'hi\n',
    stoppedBy: 'timeout',
    truncated: false,
  })
})

test.each([
  ['closing', (sender: EventEmitter) => sender.emit('destroyed')],
  [
    'reloading',
    (sender: EventEmitter) =>
      sender.emit('did-start-navigation', {
        isMainFrame: true,
        isSameDocument: false,
      }),
  ],
] as const)('%s the window ends its command', async (_, leave) => {
  confirming = Promise.withResolvers<null>()
  confirming.resolve(null)
  // oxlint-disable-next-line unicorn/prefer-event-target -- Electron's WebContents is a Node EventEmitter.
  const sender = new EventEmitter()
  const fiber = start('sleep 5', 'window', { sender })
  await Bun.sleep(100)
  leave(sender)
  expect(await Effect.runPromise(Fiber.join(fiber))).toMatchObject({
    stoppedBy: 'user',
  })
  expect(sender.listenerCount('did-start-navigation')).toBe(0)
})
