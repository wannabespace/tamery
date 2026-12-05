import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { useMutation, useQuery } from '@tanstack/react-query'

import { machine } from '~/core/runtime/machine/machine'
import { thisMachineQuery } from '~/core/runtime/machine/pairing'

const describeStatus = (
  status:
    | Awaited<ReturnType<NonNullable<Window['electron']>['machine']['status']>>
    | null
    | undefined
) => {
  if (status?.turnedOff) {
    return 'Off. Your other devices cannot use this computer.'
  }
  if (status?.status === 'starting') {
    return 'Starting…'
  }
  if (status?.status === 'failed') {
    return status.message
  }
  if (status?.status === 'on') {
    return status.registerError
      ? `Your other devices cannot use it until it is listed in your account: ${status.registerError}`
      : 'Your other devices can use it while Tamery is open.'
  }
  return 'Not running. Restart Tamery to try again.'
}

export const ThisComputerRow = ({ name }: { name: string | null }) => {
  const { data: status } = useQuery(thisMachineQuery)
  const turnOn = useMutation({
    meta: { event: 'machine_shared' },
    mutationFn: machine.turnThisComputerOn,
  })
  const turnOff = useMutation({
    meta: { event: 'machine_unshared' },
    mutationFn: machine.turnThisComputerOff,
  })
  const error = turnOn.error ?? turnOff.error
  const isTurningOn = turnOn.isPending && !!status?.turnedOff

  const description = error ? (
    <span className="text-destructive wrap-break-word">{error.message}</span>
  ) : (
    describeStatus(status)
  )

  return (
    <SettingsRow
      title={
        <span>
          This computer
          {name && (
            <span data-mask className="text-muted-foreground">
              {' '}
              {name}
            </span>
          )}
        </span>
      }
      description={description}
    >
      {status && (
        <Button
          variant="outline"
          size="sm"
          disabled={isTurningOn || turnOff.isPending}
          onClick={() => {
            turnOn.reset()
            turnOff.reset()
            if (status.turnedOff) {
              turnOn.mutate()
            } else {
              turnOff.mutate()
            }
          }}
        >
          <LoadingContent loading={isTurningOn || turnOff.isPending}>
            {status.turnedOff ? 'Turn on' : 'Turn off'}
          </LoadingContent>
        </Button>
      )}
    </SettingsRow>
  )
}
