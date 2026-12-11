import { HugeiconsIcon } from '@hugeicons/react'
import type { IconSvgElement } from '@hugeicons/react'
import type { LocalChange } from '@tamery/chat/local-changes'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { useTabContext } from '~/core/connection/route'

import { folderQuery } from '../folder/folder'
import { localChanges } from '../session/chat-client'
import { approvalModeValue } from '../stores'
import { CallDecision } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { ToolCard, ToolCardHeader } from './tool-card'

const getStatusText = (hasFolder: boolean, isChecking: boolean) => {
  if (!hasFolder) {
    return 'Only in the desktop app with its folder'
  }
  return isChecking ? 'Checking for Auto…' : 'Waiting for you'
}

export const WaitingChange = ({
  actions,
  call,
  children,
  icon,
  title,
}: {
  actions: Required<
    Pick<NonNullable<ToolPartActions['decide']>, 'file' | 'fileAuto'>
  >
  call: LocalChange
  children: ReactNode
  icon: IconSvgElement
  title: ReactNode
}) => {
  const { connectionResource } = useTabContext()
  const { data: folder } = useQuery(
    folderQuery(connectionResource.connectionId)
  )
  const hasFolder = !!folder
  const isAuto = useSubscription(approvalModeValue) === 'auto'
  const isChecking = useSubscription(localChanges.localChangesStore, {
    selector: (changes) => changes[call.toolCallId] === 'checking',
  })
  const { fileAuto } = actions

  useEffect(() => {
    if (isAuto && hasFolder) {
      void fileAuto(call)
    }
  }, [call, fileAuto, hasFolder, isAuto])

  return (
    <ToolCard>
      <ToolCardHeader
        icon={<HugeiconsIcon icon={icon} strokeWidth={2} />}
        title={title}
        status={getStatusText(hasFolder, isChecking)}
        actions={
          <CallDecision
            canRun={hasFolder && !isChecking}
            onDecide={(approved) => actions.file({ approved, change: call })}
          />
        }
      />
      {children}
    </ToolCard>
  )
}
