import { ComputerIcon } from '@hugeicons/core-free-icons'
import { Button } from '@tamery/ui/components/button'
import { IconEmpty } from '@tamery/ui/components/custom/icon-empty'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { Link } from '~/components/link'
import { rpc } from '~/core/api/rpc'
import { FetchingReason } from '~/core/connection/fetching-reason'
import type { MachineRoute } from '~/core/runtime/machine/pairing'
import { useMachines } from '~/core/runtime/machine/pairing'

import { useConnectMachine } from './use-connect-machine'
import { useTeammateSharing } from './use-teammate-sharing'

const describeTeammateRoute = ({
  canStop,
  isLinkKnown,
  link,
  name,
}: {
  canStop: boolean
  isLinkKnown: boolean
  link: { ownerName: string; publicKey: string | null } | null | undefined
  name: ReactNode
}) => {
  if (isLinkKnown && !link) {
    return (
      <>
        This connection no longer runs through a teammate’s computer.{' '}
        {canStop
          ? 'Stop running it there to pick where it runs.'
          : 'An editor of the workspace can stop running it there.'}
      </>
    )
  }
  if (link && !link.publicKey) {
    return <>{name} is offline. It runs this connection again once it is on.</>
  }
  return (
    <>
      <span data-mask>{link?.ownerName ?? 'Its owner'}</span> runs this
      connection for the workspace on their computer. Connect to run queries
      through it, with your workspace role.
    </>
  )
}

export const MachineNotPaired = ({
  connectionId,
  route,
}: {
  connectionId: string
  route: MachineRoute
}) => {
  const sharing = useTeammateSharing(route.isTeammate ? connectionId : null)
  const listed = useMachines().find(({ id }) => id === route.machineId)
  const connect = useConnectMachine({
    machineId: route.machineId,
    urls: listed?.urls ?? [],
  })
  const { data: link, isSuccess: isLinkKnown } = useQuery({
    ...rpc.GetMachineLink.queryOptions({
      input: { machineId: route.machineId },
    }),
    enabled: route.isTeammate,
    refetchInterval: 10_000,
  })
  const name = (
    <span data-mask>{link ? `${link.ownerName}’s computer` : route.name}</span>
  )

  let description = route.isTeammate ? (
    describeTeammateRoute({ canStop: !!sharing, isLinkKnown, link, name })
  ) : (
    <>Connect this app to {name} to run this connection’s queries there.</>
  )
  if (connect.error) {
    description = <FetchingReason reason={connect.error.message} />
  } else if (connect.code && !route.isTeammate) {
    description = (
      <>
        Allow this app on {name} only if it shows{' '}
        <InlineCode>{connect.code}</InlineCode>.
      </>
    )
  } else if (!(listed || route.isTeammate)) {
    description = (
      <>
        This machine is no longer in your account. Pick where it runs from the
        connection’s menu, under Runs on.
      </>
    )
  }

  return (
    <div className="flex h-screen min-h-[inherit] flex-col">
      <IconEmpty
        icon={ComputerIcon}
        title={<>Runs on {name}</>}
        description={description}
      >
        <div className="flex gap-2">
          {!route.isTeammate && (
            <Button
              variant="outline"
              render={
                <Link
                  to="/settings/$section"
                  params={{ section: 'machines' }}
                />
              }
            >
              Machines
            </Button>
          )}
          {route.isTeammate && sharing && (
            <Button variant="outline" onClick={() => sharing.stop()}>
              Stop running it there
            </Button>
          )}
          <Button
            disabled={
              connect.isPending ||
              (route.isTeammate ? !link?.publicKey : !listed)
            }
            onClick={() => connect.connect()}
          >
            <LoadingContent loading={connect.isPending}>Connect</LoadingContent>
          </Button>
        </div>
      </IconEmpty>
    </div>
  )
}
