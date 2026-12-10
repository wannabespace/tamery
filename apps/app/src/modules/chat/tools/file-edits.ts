import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'

import { inFolder } from '../folder/folder'
import type { WaitingCall } from './waiting-calls'
import { decideCall } from './waiting-calls'

export const DECLINED_EDIT = 'The user declined this change to a file.'

/** WARN(security): Every file change waits for Run, even in Auto: the judge reads only SQL. */
export const fileEdits = {
  decide: ({
    call,
    connectionResourceId,
    ...decision
  }: {
    approved: boolean
    call: WaitingCall<ChatTools['edit_file']['input']>
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    transcript: AppUIMessage[]
  }) =>
    decideCall({
      ...decision,
      call,
      declined: DECLINED_EDIT,
      event: 'ai_chat_file_edit_decided',
      run: inFolder(connectionResourceId, (folders, connectionId) =>
        folders.edit({ ...call.input, connectionId })
      ),
      tool: 'edit_file',
    }),
}
