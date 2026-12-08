import { ArrowTurnBackwardIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import { Separator } from '@tamery/ui/components/separator'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { Effect } from 'effect'
import { useSubscription } from 'seitu/react'
import { toast } from 'sonner'

import { runtime } from '~/core/runtime/runtime'

import { useRunnerTab } from '../store'
import { runnerTransaction } from '../transaction'

const endings = {
  commit: {
    done: 'Transaction committed',
    icon: Tick02Icon,
    label: 'Commit',
    tooltip: 'Save the changes made since BEGIN',
  },
  rollback: {
    done: 'Transaction rolled back',
    icon: ArrowTurnBackwardIcon,
    label: 'Rollback',
    tooltip: 'Discard the changes made since BEGIN',
  },
} as const

// WARN(race): `disabled` while the tab runs: a transaction ended mid-run sends the remaining statements to the pool, where they autocommit.
export const TransactionControls = ({ disabled }: { disabled: boolean }) => {
  const tab = useRunnerTab()
  const open = useSubscription(runnerTransaction.state(tab))

  if (!open) {
    return null
  }

  const end = (reason: keyof typeof endings) =>
    runtime.runPromise(
      runnerTransaction.close(tab, reason).pipe(
        Effect.match({
          onFailure: (error) => toast.error(error.message),
          onSuccess: () => toast.success(endings[reason].done),
        })
      )
    )

  return (
    <>
      <Separator orientation="vertical" className="mx-0.5 h-4!" />
      {(open.failed
        ? (['rollback'] as const)
        : (['commit', 'rollback'] as const)
      ).map((reason) => (
        <Tooltip key={reason}>
          <TooltipTrigger
            render={
              <Button
                disabled={disabled}
                size="sm"
                variant={open.failed ? 'warning' : 'outline'}
                onClick={() => end(reason)}
              />
            }
          >
            <HugeiconsIcon icon={endings[reason].icon} strokeWidth={2} />
            {endings[reason].label}
          </TooltipTrigger>
          <TooltipContent>
            {open.failed
              ? 'The transaction failed and cannot be committed. Discard its changes'
              : endings[reason].tooltip}
          </TooltipContent>
        </Tooltip>
      ))}
    </>
  )
}
