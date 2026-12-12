import os from 'node:os'
import process from 'node:process'

import { intro, log, outro } from '@clack/prompts'
import { MACHINE_PAIR_PATH } from '@tamery/shared/machine'
import { PORTS } from '@tamery/shared/net/ports'
import { hasErrnoCode } from '@tamery/shared/utils/errno'
import { Effect, Redacted } from 'effect'

import { Analytics } from '../analytics'
import { openBrowser } from '../browser'
import { configFiles } from '../config-files'
import { env } from '../env'
import { PortBusy, UsageError } from '../errors'
import { approvals } from '../machine/approvals'
import { pairings } from '../machine/pairings'
import { startMachine } from '../machine/run'
import { paint } from '../paint'
import { getAccount, untilSignedOut } from '../sign-in'
import { Updates } from '../update-check'
import { Vault } from '../vault'

const MAX_PORT = 65_535

const stopSignal = Effect.callback<undefined>((resume) => {
  const stop = () => resume(Effect.undefined)
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  return Effect.sync(() => {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  })
})

export const machine = Effect.fn(function* machine(options: {
  port: string
  publicUrl: string | undefined
}) {
  const analytics = yield* Analytics
  const port = Number(options.port)
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    return yield* new UsageError({
      message: '--port must be a number from 1 to 65535.',
    })
  }
  const publicUrl = options.publicUrl ? URL.parse(options.publicUrl) : null
  if (
    options.publicUrl &&
    (publicUrl?.protocol !== 'https:' ||
      publicUrl.username ||
      publicUrl.password)
  ) {
    return yield* new UsageError({
      message:
        '--public-url must be an https:// URL, such as https://db-box.tail1234.ts.net.',
    })
  }
  intro(`${paint.brand('◆ Tamery machine')} ${paint.dim(env.VERSION)}`)
  const account = yield* getAccount()
  const name = os.hostname().replace(/\.local$/u, '')
  approvals.clear()
  const running = Effect.scoped(
    Effect.gen(function* runningMachine() {
      const { linkError, registerError, url } = yield* startMachine({
        approver: approvals,
        name,
        port,
        publicUrl,
        userId: account.id,
      }).pipe(
        Effect.catchTag('ListenFailed', (failure) =>
          Effect.fail(
            hasErrnoCode(
              failure.cause && Redacted.value(failure.cause),
              'EADDRINUSE'
            )
              ? new PortBusy({ port })
              : failure
          )
        )
      )
      const updates = yield* Updates
      yield* Effect.forkScoped(updates.check)
      if (registerError) {
        log.warn(
          `Could not list this machine in your account: ${registerError} No connection runs on it until it is listed; it tries again every 5 minutes.`
        )
      }
      if (linkError) {
        log.warn(
          `Your other computers cannot reach this machine through Tamery: ${linkError}`
        )
      }
      log.info(
        [
          `${paint.bold(name)} ${paint.dim('·')} ${account.email}`,
          `${paint.dim('Listening on')} ${url}`,
          ...(linkError
            ? []
            : [`${paint.dim('Reached through')} Tamery, end-to-end encrypted`]),
          ...(publicUrl
            ? [`${paint.dim('Also reached at')} ${publicUrl.origin}`]
            : []),
        ].join('\n')
      )
      const vault = yield* Vault
      if (yield* vault.keyInFile) {
        log.warn(
          `No keychain here: saved secrets are protected only by the permissions of ${configFiles.dir}.`
        )
      }

      const connectUrl = `${env.WEB_URL}${MACHINE_PAIR_PATH}`
      const paired = [...new Set(pairings.labels())]
      const teammates = pairings.teammates()
      yield* analytics.capture('machine_started', {
        custom_port: port !== PORTS.MACHINE,
        paired_browsers: paired.length,
        remote: !!publicUrl,
      })
      if (paired.length === 0) {
        yield* openBrowser(connectUrl)
      }
      log.step(
        [
          ...(paired.length > 0
            ? [
                `Paired with ${paired.map((label) => paint.bold(label)).join(', ')}`,
              ]
            : []),
          ...(teammates.length > 0
            ? [
                `Teammates: ${teammates.map(({ label }) => paint.bold(label)).join(', ')} ${paint.dim(`(remove with ${paint.accent('tamery machine teammates')})`)}`,
              ]
            : []),
          `${paint.dim(paired.length > 0 ? 'Connect another browser at' : 'Connect a browser at')} ${paint.link(connectUrl)}`,
          paint.dim('Ctrl+C to stop'),
        ].join('\n')
      )
      yield* stopSignal
    })
  )
  const signedOut = yield* Effect.raceFirst(
    Effect.as(running, false),
    Effect.as(untilSignedOut(account), true)
  )
  outro(
    signedOut
      ? `${account.email} signed out of this computer, so the machine on ${name} stopped. Run ${paint.accent('tamery machine')} to sign in again.`
      : `Machine on ${name} stopped.`
  )
})
