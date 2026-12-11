import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { log } from '@clack/prompts'
import { Effect, Option, Schedule, Schema } from 'effect'

import { configFiles } from '../config-files'
import { paint } from '../paint'
import { askInTerminal } from './terminal-question'

const decodeRequestFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ question: Schema.String }))
)

const ANSWER_TIMEOUT_MS = 2 * 60 * 1000
const POLL_MS = 500
const MAX_WAITING = 3
const ALLOWED = 'allowed'

const getFiles = (id: string) => ({
  answer: path.join(configFiles.requests, `${id}.answer`),
  request: path.join(configFiles.requests, `${id}.json`),
})

/** WARN(race): The first answer stands, since the machine's terminal and `tamery machine approve` can both be asking. */
const decide = (id: string, allowed: boolean) => {
  configFiles.create(getFiles(id).answer, allowed ? ALLOWED : 'declined')
}

const waiting = () =>
  configFiles
    .readAll(configFiles.requests, decodeRequestFile)
    .filter(({ id }) => !fs.existsSync(getFiles(id).answer))

const isFull = () => waiting().length >= MAX_WAITING

export const approvals = {
  ask: Effect.fn(function* ask({
    code,
    label,
    teammate,
  }: {
    code: string
    label: string
    teammate: string | null
  }) {
    if (isFull()) {
      return false
    }
    const question = teammate
      ? `Allow your teammate ${paint.bold(teammate)} to run queries through this computer on the connections you let teammates use? Only if their Tamery shows ${paint.bold(code)}.`
      : `Allow ${paint.bold(label)} to run queries on this computer, with its files, SSH keys and credentials? Only if Tamery shows ${paint.bold(code)}.`
    const id = randomUUID()
    const files = getFiles(id)
    configFiles.write(files.request, JSON.stringify({ question }))
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        configFiles.remove(files.request)
        configFiles.remove(files.answer)
      })
    )
    if (process.stdin.isTTY) {
      yield* Effect.forkScoped(
        askInTerminal(question).pipe(
          Effect.tap((allowed) =>
            Effect.sync(() => allowed !== null && decide(id, allowed))
          )
        )
      )
    } else {
      log.info(
        `${question} Run ${paint.accent('tamery machine approve')} to answer.`
      )
    }
    const answer = yield* Effect.try(() =>
      fs.readFileSync(files.answer, 'utf-8')
    ).pipe(
      Effect.retry(Schedule.spaced(POLL_MS)),
      Effect.timeoutOption(ANSWER_TIMEOUT_MS),
      Effect.orDie
    )
    return Option.getOrNull(answer) === ALLOWED
  }, Effect.scoped),
  clear: () => configFiles.remove(configFiles.requests),
  decide,
  isFull,
  waiting,
}
