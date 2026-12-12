import { Delete02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { MachineId } from '@tamery/shared/machine'
import { MACHINE_INSTALL_COMMANDS } from '@tamery/shared/machine'
import { Button } from '@tamery/ui/components/button'
import { CopyButton } from '@tamery/ui/components/custom/copy-button'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { RemoveDialog } from '@tamery/ui/components/custom/remove-dialog'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useMutation, useQuery } from '@tanstack/react-query'
import { formatDistanceStrict } from 'date-fns'
import { Predicate } from 'effect'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { queryClient, trackMutation } from '~/core/api/query-client'
import { mutateOffline, useCollections } from '~/core/collections'
import { FetchingReason } from '~/core/connection/fetching-reason'
import { machine } from '~/core/runtime/machine/machine'
import type { MachinePairing } from '~/core/runtime/machine/pairing'
import {
  getMachineStatusMessage,
  useMachineStatus,
} from '~/core/runtime/machine/status'
import { runtime } from '~/core/runtime/runtime'
import { aiProvidersQueryOptions } from '~/core/user/ai-providers'
import {
  hasAgentProvider,
  machineAgentsQuery,
} from '~/modules/chat/agent/agents'

import { OnlineStatus } from './online-status'
import { useConnectMachine } from './use-connect-machine'

const RUNNING_WITHIN_MS = 10 * 60 * 1000
const CLOCK_MS = 60 * 1000

export interface ListedMachine {
  id: MachineId
  isListed: boolean
  name: string
  seenAt: Date | null
  urls: readonly string[]
}

const UnpairedStatus = ({
  code,
  seenAt,
}: {
  code: string | null
  seenAt: Date | null
}) => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), CLOCK_MS)
    return () => clearInterval(clock)
  }, [])
  if (code) {
    return (
      <>
        Allow this app on that computer only if it shows{' '}
        <InlineCode>{code}</InlineCode>.
      </>
    )
  }
  if (!seenAt) {
    return 'Not connected.'
  }
  return now - seenAt.getTime() < RUNNING_WITHIN_MS
    ? 'Running. Choose it under Runs on in a connection.'
    : `Last seen ${formatDistanceStrict(seenAt, now, { addSuffix: true })}.`
}

const MachineAgentsRow = ({
  name,
  pairing,
}: {
  name: ReactNode
  pairing: MachinePairing
}) => {
  const { data: aiProviders } = useQuery(aiProvidersQueryOptions)
  const agentsQuery = machineAgentsQuery(pairing)
  const agents = useQuery({
    ...agentsQuery,
    enabled: !!aiProviders && hasAgentProvider(aiProviders),
  })
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: agentsQuery.queryKey })
  const allow = useMutation(
    trackMutation(
      'machine_agents_allowed',
      (_: undefined, allowed) => ({ allowed: allowed === true }),
      {
        mutationFn: () =>
          runtime.runPromise(machine.client(pairing).AllowMachineAgents()),
        mutationKey: ['machine', 'agents-allow'],
        onSettled: refresh,
      }
    )
  )
  const forget = useMutation({
    meta: { event: 'machine_agents_forgotten' },
    mutationFn: () =>
      runtime.runPromise(machine.client(pairing).ForgetMachineAgents()),
    mutationKey: ['machine', 'agents-forget'],
    onSettled: refresh,
  })
  const isNotAllowed = Predicate.isTagged(agents.error, 'AgentsNotAllowed')
  if (!isNotAllowed && !agents.data?.length) {
    return null
  }

  return (
    <SettingsRow
      title={<>Agents on {name}</>}
      description={
        isNotAllowed
          ? 'This app can’t chat with agents there yet. Allow it, then confirm on that computer.'
          : 'This app can chat with agents added there.'
      }
    >
      {isNotAllowed ? (
        <Button
          variant="outline"
          size="sm"
          disabled={allow.isPending}
          onClick={() => allow.mutate(undefined)}
        >
          <LoadingContent loading={allow.isPending}>Allow…</LoadingContent>
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={forget.isPending}
          onClick={() => forget.mutate()}
        >
          Stop
        </Button>
      )}
    </SettingsRow>
  )
}

export const MachineRow = ({
  listed,
  pairing,
}: {
  listed: ListedMachine
  pairing: MachinePairing | null
}) => {
  const { machinesCollection } = useCollections()
  const [isConfirming, setIsConfirming] = useState(false)
  const status = useMachineStatus(pairing)
  const connect = useConnectMachine({
    machineId: listed.id,
    urls: listed.urls,
  })
  const info = status && 'info' in status ? status.info : null
  const name = <span data-mask>{listed.name}</span>

  let description: ReactNode = (
    <UnpairedStatus code={connect.code} seenAt={listed.seenAt} />
  )
  if (connect.error) {
    description = <FetchingReason reason={connect.error.message} />
  } else if (pairing && !listed.isListed) {
    description =
      'Not listed in your account, so no connection runs on it. Check that it is online and signed in to this account.'
  } else if (pairing) {
    description =
      status?.state === 'connected' ? (
        <OnlineStatus>Connected</OnlineStatus>
      ) : (
        <FetchingReason
          reason={status ? getMachineStatusMessage(status) : 'Checking…'}
        />
      )
  }

  const remove = async () => {
    if (pairing) {
      await machine.unpair(pairing)
    }
    if (listed.isListed) {
      mutateOffline(() => machinesCollection.delete(listed.id))
    }
    posthog.capture('machine_removed')
  }

  return (
    <>
      <SettingsRow
        title={
          <span>
            {name}
            {info && (
              <span className="text-muted-foreground"> {info.version}</span>
            )}
          </span>
        }
        description={description}
      >
        {pairing ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => machine.unpair(pairing)}
          >
            Disconnect
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={connect.isPending}
            onClick={() => connect.connect()}
          >
            <LoadingContent loading={connect.isPending}>Connect</LoadingContent>
          </Button>
        )}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="icon-xs"
                variant="ghost-destructive"
                aria-label="Remove"
                onClick={() => setIsConfirming(true)}
              >
                <HugeiconsIcon icon={Delete02Icon} />
              </Button>
            }
          />
          <TooltipContent>
            Remove. A machine that still runs shows up again.
          </TooltipContent>
        </Tooltip>
      </SettingsRow>
      {pairing?.linkKey && listed.isListed && (
        <MachineAgentsRow name={name} pairing={pairing} />
      )}
      <RemoveDialog
        open={isConfirming}
        title={<>Remove {name}</>}
        description="It leaves your account, and this app and your other devices disconnect from it. A machine that still runs shows up again."
        onClose={() => setIsConfirming(false)}
        onRemove={remove}
      />
      {info && (info.latestVersion || status?.state === 'outdated') && (
        <SettingsRow
          title={
            info.latestVersion
              ? `Update available: ${info.latestVersion}`
              : 'Update required'
          }
          description={<>Update the machine on {name}, then restart it.</>}
        >
          <CopyButton
            variant="outline"
            size="sm"
            text={MACHINE_INSTALL_COMMANDS[info.installer]}
            onClick={() =>
              posthog.capture('machine_command_copied', { copied: 'update' })
            }
          >
            Copy command
          </CopyButton>
        </SettingsRow>
      )}
    </>
  )
}
