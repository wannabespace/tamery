import path from 'node:path'

import type { QueryExecutor } from '@tamery/connection/queries/executor'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import {
  Context,
  Deferred,
  Duration,
  Effect,
  Exit,
  Latch,
  Layer,
  Match,
  Option,
  Queue,
  RcMap,
  Stream,
} from 'effect'
import type { UtilityProcess } from 'electron'
import { utilityProcess } from 'electron'

import type { CopyDatabaseRequest } from '../copy-database'
import { QueryProcessFailed, QueryProcessStopped } from '../errors'
import type { QueryProcessReply, QueryProcessRequest } from '../query'
import { confirmHostKey } from './ssh-host-key'

type Answer = Exit.Exit<unknown, QueryProcessFailed | QueryProcessStopped>

interface Inflight {
  answer: Deferred.Deferred<unknown, QueryProcessFailed | QueryProcessStopped>
  log?: (line: string) => void
}

interface Running {
  inflight: Map<number, Inflight>
  worker: UtilityProcess
}

const settle = (running: Running, id: number, answer: Answer) =>
  Effect.sync(() => {
    const entry = running.inflight.get(id)
    running.inflight.delete(id)
    if (entry) {
      Deferred.doneUnsafe(entry.answer, answer)
    }
  })

const replies = (worker: UtilityProcess) =>
  Stream.callback<QueryProcessReply>((queue) => {
    const listener = (reply: QueryProcessReply) => {
      Queue.offerUnsafe(queue, reply)
    }
    return Effect.acquireRelease(
      Effect.sync(() => worker.on('message', listener)),
      () => Effect.sync(() => worker.off('message', listener))
    )
  })

const answerReplies = (running: Running) =>
  Stream.runForEach(replies(running.worker), (reply) =>
    Match.value(reply).pipe(
      Match.discriminators('type')({
        copyLog: ({ id, line }) =>
          Effect.try(() => running.inflight.get(id)?.log?.(line)).pipe(
            Effect.ignore
          ),
        error: ({ error, id }) =>
          settle(
            running,
            id,
            Exit.fail(new QueryProcessFailed({ message: error }))
          ),
        hostKey: ({ hostKeyId, prompt }) =>
          confirmHostKey(prompt).pipe(
            Effect.flatMap((trusted) =>
              Effect.sync(() => {
                running.worker.postMessage({
                  hostKeyId,
                  trusted,
                  type: 'hostKey',
                } satisfies QueryProcessRequest)
              })
            ),
            Effect.forkScoped
          ),
        result: ({ id, result }) => settle(running, id, Exit.succeed(result)),
      }),
      Match.exhaustive
    )
  )

const make = Effect.gen(function* makeQueryProcess() {
  let nextId = 0

  const processes: RcMap.RcMap<'database', Running> = yield* RcMap.make({
    idleTimeToLive: Duration.infinity,
    lookup: (key: 'database') =>
      Effect.gen(function* forkQueryProcess() {
        const exited = Latch.makeUnsafe()
        const running: Running = yield* Effect.acquireRelease(
          Effect.sync(() => {
            const worker = utilityProcess.fork(
              path.join(import.meta.dirname, './query.js'),
              [],
              { serviceName: 'Tamery Databases' }
            )
            // WARN(engine): Without a listener the emitter throws the child's error fatally into main.
            worker.on('error', (type, location) => {
              console.error('[Database process]', type, location)
            })
            worker.once('exit', () => Latch.openUnsafe(exited))
            return { inflight: new Map(), worker }
          }),
          (stopped) =>
            Effect.andThen(
              Effect.sync(() => {
                stopped.worker.kill()
              }),
              Effect.forEach([...stopped.inflight.keys()], (id) =>
                settle(stopped, id, Exit.fail(new QueryProcessStopped()))
              )
            )
        )
        // WARN(contract): Replies stop only with the process, so if the stream ends any other way nothing would answer and the process is replaced.
        yield* answerReplies(running).pipe(
          Effect.exit,
          Effect.andThen(RcMap.invalidate(processes, key)),
          Effect.forkScoped({ startImmediately: true })
        )
        yield* Latch.await(exited).pipe(
          Effect.andThen(RcMap.invalidate(processes, key)),
          Effect.forkScoped
        )
        return running
      }),
  })

  const request = Effect.fn(function* request(
    build: (id: number) => QueryProcessRequest,
    log?: (line: string) => void
  ) {
    const running = yield* Effect.scoped(RcMap.get(processes, 'database'))
    const id = nextId
    nextId += 1
    const answer = yield* Deferred.make<
      unknown,
      QueryProcessFailed | QueryProcessStopped
    >()
    running.inflight.set(id, { answer, log })
    running.worker.postMessage(build(id))
    return yield* Deferred.await(answer)
  })

  const notifyRunning = (message: QueryProcessRequest) =>
    Effect.scoped(RcMap.getOption(processes, 'database')).pipe(
      Effect.flatMap((running) =>
        Effect.sync(() => {
          if (Option.isSome(running)) {
            running.value.worker.postMessage(message)
          }
        })
      )
    )

  return {
    call: <Method extends keyof QueryExecutor>(
      dialect: Dialect,
      method: Method,
      args: Parameters<QueryExecutor[Method]>[0]
    ) =>
      request((id) => ({ args, dialect, id, method, type: 'call' })).pipe(
        Effect.map(
          (outcome) => outcome as Awaited<ReturnType<QueryExecutor[Method]>>
        )
      ),
    cancelCopy: (copyId: string) =>
      notifyRunning({ copyId, type: 'cancelCopy' }),
    copyDatabase: (copy: CopyDatabaseRequest, log: (line: string) => void) =>
      request((id) => ({ id, request: copy, type: 'copyDatabase' }), log).pipe(
        Effect.as(null)
      ),
    resetTransactions: notifyRunning({ type: 'resetTransactions' }),
  }
})

export class QueryProcess extends Context.Service<
  QueryProcess,
  Effect.Success<typeof make>
>()('desktop/QueryProcess') {
  static readonly layer = Layer.effect(this, make)
}
