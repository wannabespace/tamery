import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { env } from '@tamery/cli/src/env'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Effect } from 'effect'
import { RpcClient } from 'effect/rpc'
import { app } from 'electron'

export type FileChange =
  | {
      newText: string | null
      oldText: string | null
      path: string
      toolName: 'delete_file' | 'edit_file'
    }
  | { command: string; toolName: 'run_command' }

/** WARN(security): Main asks the api at its own build's address and binds the change, so a window can neither fake a verdict nor swap the change. */
export const judgeChange = Effect.fn(
  function* judgeChange(input: {
    change: FileChange
    chatId: string
    token: string
    toolCallId: string
  }) {
    const api = yield* RpcClient.make(ApiRpcs).pipe(
      Effect.provide(
        rpcProtocol({
          headers: Effect.succeed({
            Authorization: `Bearer ${input.token}`,
            'x-desktop': 'true',
            'x-desktop-version': app.getVersion(),
          }),
          url: `${env.API_URL}${RPC_PATH}`,
          version: app.getVersion(),
        })
      )
    )
    return yield* api.JudgeStatement({
      change: input.change,
      chatId: input.chatId,
      toolCallId: input.toolCallId,
    })
  },
  Effect.scoped,
  Effect.catchCause(() => Effect.succeed(null))
)
