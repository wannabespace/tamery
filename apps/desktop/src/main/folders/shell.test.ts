import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

import type { Duration } from 'effect'
import { Effect, Fiber } from 'effect'

import { makeOutput, runShell } from './shell'

const root = await realpath(await mkdtemp(path.join(tmpdir(), 'tamery-')))
const run = (
  command: string,
  {
    env = process.env,
    folder = root,
    runTime,
  }: { env?: NodeJS.ProcessEnv; folder?: string; runTime?: Duration.Input } = {}
) => {
  const output = makeOutput(env)
  return Effect.map(
    runShell({ command, env, output, root: folder, runTime }),
    (ended) => ({ ...ended, ...output.read() })
  )
}

afterAll(() => rm(root, { force: true, recursive: true }))

test('a command runs in the folder and gives back all it printed and its exit code', async () => {
  expect(
    await Effect.runPromise(
      run(String.raw`pwd; printf "\033[31mred\033[0m" >&2; exit 3`)
    )
  ).toEqual({
    exitCode: 3,
    output: `${root}\nred`,
    stoppedBy: null,
    truncated: false,
  })
})

test('long output keeps its end', async () => {
  const { output, truncated } = await Effect.runPromise(
    run('seq 1 20000; echo end')
  )
  expect(truncated).toBe(true)
  expect(output).toHaveLength(30_000)
  expect(output.endsWith('20000\nend\n')).toBe(true)
})

test('a secret from the environment never comes back in the output', async () => {
  const { output } = await Effect.runPromise(
    run('env', {
      env: {
        ...process.env,
        GITHUB_TOKEN: 'ghp_secret_value',
        SHORT_KEY: 'abc',
      },
    })
  )
  expect(output).toContain('GITHUB_TOKEN=<redacted>')
  expect(output).not.toContain('ghp_secret_value')
  expect(output).toContain('SHORT_KEY=abc')
})

test('stopping a command ends everything it started, a new session included', async () => {
  const left = path.join(root, 'left')
  const escaped = path.join(root, 'escaped')
  const fiber = Effect.runFork(
    run(
      `(sleep 0.4; touch ${left}) & perl -MPOSIX -e 'setsid(); sleep 1; open(my $f, ">", "${escaped}")' & wait`
    )
  )
  await Bun.sleep(150)
  await Effect.runPromise(Fiber.interrupt(fiber))
  await Bun.sleep(1200)
  expect(await Bun.file(left).exists()).toBe(false)
  expect(await Bun.file(escaped).exists()).toBe(false)
})

test('stopping asks the command to end before killing it', async () => {
  const fiber = Effect.runFork(
    run(
      "trap 'echo cleaned; exit 0' TERM; echo started; while true; do sleep 0.05; done",
      {
        runTime: '300 millis',
      }
    )
  )
  const ended = await Effect.runPromise(Fiber.join(fiber))
  expect(ended).toMatchObject({ exitCode: null, stoppedBy: 'timeout' })
  expect(ended.output).toContain('started')
  expect(ended.output).toContain('cleaned')
})

test('a command ignoring the request to end is killed', async () => {
  const started = Date.now()
  const ended = await Effect.runPromise(
    run("trap '' TERM; while true; do sleep 0.05; done", {
      runTime: '100 millis',
    })
  )
  expect(ended.stoppedBy).toBe('timeout')
  expect(Date.now() - started).toBeLessThan(5000)
})

test('a folder that is gone fails, never crashes', async () => {
  const failure = await Effect.runPromise(
    Effect.flip(run('ls', { folder: path.join(root, 'gone') }))
  )
  expect(failure.message).toContain('did not start')
})
