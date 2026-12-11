import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { Effect, Fiber } from 'effect'

import { runShell } from './shell'

const root = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
const run = (command: string, folder = root) =>
  runShell({ command, env: process.env, root: folder })

afterAll(() => rm(root, { force: true, recursive: true }))

test('a command runs in the folder and gives back all it printed and its exit code', async () => {
  expect(
    await Effect.runPromise(
      run(String.raw`pwd; printf "\033[31mred\033[0m" >&2; exit 3`)
    )
  ).toEqual({ exitCode: 3, output: `${root}\nred`, truncated: false })
})

test('long output keeps its end', async () => {
  const { output, truncated } = await Effect.runPromise(
    run('seq 1 20000; echo end')
  )
  expect(truncated).toBe(true)
  expect(output).toHaveLength(30_000)
  expect(output.endsWith('20000\nend\n')).toBe(true)
})

test('stopping a command ends everything it started', async () => {
  const left = path.join(root, 'left')
  const fiber = Effect.runFork(run(`(sleep 0.4; touch ${left}) & wait`))
  await Bun.sleep(100)
  await Effect.runPromise(Fiber.interrupt(fiber))
  await Bun.sleep(600)
  expect(await Bun.file(left).exists()).toBe(false)
})

test('a folder that is gone fails, never crashes', async () => {
  const failure = await Effect.runPromise(
    Effect.flip(run('ls', path.join(root, 'gone')))
  )
  expect(failure.message).toContain('did not start')
})
