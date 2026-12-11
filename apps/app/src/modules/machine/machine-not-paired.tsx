import { ComputerIcon } from '@hugeicons/core-free-icons'
import { Button } from '@tamery/ui/components/button'
import { IconEmpty } from '@tamery/ui/components/custom/icon-empty'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { useQuery } from '@tanstack/react-query'

import { Link } from '~/components/link'
import { rpc } from '~/core/api/rpc'
import { FetchingReason } from '~/core/connection/fetching-reason'
import type { MachineRoute } from '~/core/runtime/machine/pairing'
import { useMachines } from '~/core/runtime/machine/pairing'

import { useConnectMachine } from './use-connect-machine'

export const MachineNotPaired = ({ route }: { route: MachineRoute }) => {
  const listed = useMachines().find(({ id }) => id === route.machineId)
  const connect = useConnectMachine({
    machineId: route.machineId,
    urls: listed?.urls ?? [],
  })
  const { data: link } = useQuery({
    ...rpc.GetMachineLink.queryOptions({
      input: { machineId: route.machineId },
    }),
    enabled: route.isTeammate,
    refetchInterval: 10_000,
  })
  const owner = link?.ownerName ?? 'Its owner'
  const name = (
    <span data-mask>{link ? `${link.ownerName}’s computer` : route.name}</span>
  )

  let description = route.isTeammate ? (
    <>
      <span data-mask>{owner}</span> lets teammates run this connection on their
      computer. Ask to use it, and they allow this app there once.
    </>
  ) : (
    <>Connect this app to {name} to run this connection’s queries there.</>
  )
  if (connect.error) {
    description = <FetchingReason reason={connect.error.message} />
  } else if (connect.code) {
    description = route.isTeammate ? (
      <>
        Tell <span data-mask>{owner}</span> this code:{' '}
        <InlineCode>{connect.code}</InlineCode>. They allow this app only if
        their computer shows it.
      </>
    ) : (
      <>
        Allow this app on {name} only if it shows{' '}
        <InlineCode>{connect.code}</InlineCode>.
      </>
    )
  } else if (route.isTeammate && link && !link.publicKey) {
    description = (
      <>
        {name} is offline. It runs this connection again once{' '}
        <span data-mask>{link.ownerName}</span> opens Tamery there.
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
          <Button
            disabled={
              connect.isPending ||
              (route.isTeammate ? !link?.publicKey : !listed)
            }
            onClick={() => connect.connect()}
          >
            <LoadingContent loading={connect.isPending}>
              {route.isTeammate ? 'Ask to use it' : 'Connect'}
            </LoadingContent>
          </Button>
        </div>
      </IconEmpty>
    </div>
  )
}
