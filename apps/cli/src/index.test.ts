import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

const env = {
  ...process.env,
  API_URL: 'https://api.tamery.test',
  MAIN_URL: 'https://tamery.test',
  NO_COLOR: '1',
  TAMERY_CONFIG_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'tamery-cli-')),
  WEB_URL: 'https://app.tamery.test',
}

setDefaultTimeout(30_000)

const tamery = (...args: string[]) => {
  const { exitCode, stderr, stdout } = Bun.spawnSync(
    ['bun', path.join(import.meta.dirname, 'index.ts'), ...args],
    { env }
  )
  return { exitCode, output: `${stdout}${stderr}` }
}

describe('commands', () => {
  test('no command prints the help', () => {
    const { exitCode, output } = tamery()
    expect(exitCode).toBe(0)
    expect(output).toContain('machine')
    expect(output).not.toContain('approve')
    expect(output).toContain('whoami')
  })

  test("a command's help lists only its own options", () => {
    expect(tamery('machine', '--help').output).toContain('--port')
    expect(tamery('machine', '--help').output).toContain('approve')
    expect(tamery('login', '--help').output).not.toContain('--port')
  })

  test('an unknown command fails', () => {
    const { exitCode, output } = tamery('bogus')
    expect(exitCode).toBe(1)
    expect(output).toContain('Unknown command bogus')
  })

  test('a usage error never prints a password', () => {
    const { exitCode, output } = tamery('postgres://admin:hunter2@db/app')
    expect(exitCode).toBe(1)
    expect(output).toContain('Unknown command')
    expect(output).not.toContain('hunter2')
  })

  test('-v prints the version', () => {
    expect(tamery('-v').output.trim()).toMatch(/^\d+\.\d+\.\d+/u)
  })

  test('the machine refuses a port out of range before starting', () => {
    const { exitCode, output } = tamery('machine', '--port', '0')
    expect(exitCode).toBe(1)
    expect(output).toContain('--port must be a number from 1 to 65535.')
  })

  test.each([
    [['--public-url', 'https://mac.example.com']],
    [['--public-url=https://mac.example.com']],
  ])('the removed --public-url fails naming itself (%p)', (args) => {
    const { exitCode, output } = tamery('machine', ...args)
    expect(exitCode).toBe(1)
    expect(output).toContain('--public-url was removed')
    expect(tamery('machine', '--help').output).not.toContain('--public-url')
  })

  test('a command group without a subcommand prints its help', () => {
    const { exitCode, output } = tamery('connection')
    expect(exitCode).toBe(0)
    expect(output).toContain('create')
  })

  test("a command's help describes its arguments", () => {
    expect(tamery('query', '--help').output).toContain('Its id or name')
  })

  test('a script that is not signed in fails instead of waiting for a browser', () => {
    const { exitCode, output } = tamery('query', 'prod', 'select 1')
    expect(exitCode).toBe(1)
    expect(output).toContain('Not signed in.')
  })

  test('a connection update with nothing to change fails before signing in', () => {
    const { exitCode, output } = tamery('connection', 'update', 'prod')
    expect(exitCode).toBe(1)
    expect(output).toContain('Nothing to change.')
  })

  test('a query without a statement fails before signing in', () => {
    const { exitCode, output } = tamery('query', 'prod')
    expect(exitCode).toBe(1)
    expect(output).toContain('Pass the statement after the connection')
  })

  test('a subcommand of machine runs instead of the machine', () => {
    const { exitCode, output } = tamery('machine', 'unpair-all')
    expect(exitCode).toBe(0)
    expect(output).toContain('Every browser is unpaired.')
  })
})
