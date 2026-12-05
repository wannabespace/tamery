import type { AgentCall } from '@tamery/shared/ai/agent-activity'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { CopyIconButton } from '@tamery/ui/components/custom/copy-button'
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'

import { getQueryLanguage } from '~/core/runtime/language'
import { formatSql } from '~/utils/formatter'

import { CallTitle } from './call-title'

export const CallDialog = ({
  call: openCall,
  onClose,
}: {
  call: AgentCall | null
  onClose: () => void
}) => {
  const { shown: call, ...popup } = usePopupValue(openCall)
  const statement = call?.statement
  const type = call?.connection?.type

  return (
    <Dialog
      {...popup}
      onOpenChange={(open) => !open && onClose()}
      variant="panel"
    >
      {call && statement && (
        <DialogContent showCloseButton={false}>
          <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
            <DialogTitle className="mx-2 min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <CallTitle call={call} />
              </span>
            </DialogTitle>
            <CopyIconButton label="Copy query" text={statement} />
            <DialogCloseButton />
          </div>
          <CodeBlock
            // oxlint-disable-next-line shadcn/no-restyle -- the block sits flush under the title row
            className="no-scrollbar scroll-fade min-h-0 flex-1 py-2"
            code={type ? formatSql(statement, getDialect(type)) : statement}
            language={
              type ? getQueryLanguage(getDialect(type)).highlight : 'sql'
            }
            lineNumbers
            size="xs"
            wrap
          />
          {call.error && (
            <Alert variant="destructive" className="m-2 w-auto shrink-0">
              <AlertDescription data-mask className="wrap-break-word">
                {call.error}
              </AlertDescription>
            </Alert>
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}
