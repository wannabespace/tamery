import { Button } from '@tamery/ui/components/button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { useMutation, useQuery } from '@tanstack/react-query'

import { trackMutation } from '~/core/api/query-client'

const TEAMMATES_KEY = ['this-computer-teammates']

const listTeammates = () => window.electron?.machine.teammates() ?? []

export const ThisComputerTeammates = () => {
  const { data: teammates = [], refetch } = useQuery({
    queryFn: listTeammates,
    queryKey: TEAMMATES_KEY,
    refetchInterval: 10_000,
    staleTime: 0,
  })
  const setTeammate = useMutation({
    ...trackMutation(
      'machine_teammate_set',
      ({ removed }: { id: string; removed: boolean }) => ({ removed }),
      {
        mutationFn: (input: { id: string; removed: boolean }) =>
          window.electron?.machine.setTeammate(input) ?? Promise.resolve(),
      }
    ),
    onSettled: () => refetch(),
  })
  if (teammates.length === 0) {
    return null
  }
  return (
    <SettingsGroup title="Teammates on this computer">
      {teammates.map(({ id, label, removed }) => (
        <SettingsRow
          key={id}
          title={<span data-mask>{label}</span>}
          description={
            removed
              ? 'Removed. Stays out, though Tamery still vouches for them, until you let them back.'
              : 'Runs queries on the connections you share here, with their workspace role.'
          }
        >
          <Button
            variant="outline"
            size="sm"
            disabled={setTeammate.isPending}
            onClick={() => setTeammate.mutate({ id, removed: !removed })}
          >
            {removed ? 'Let back' : 'Remove'}
          </Button>
        </SettingsRow>
      ))}
    </SettingsGroup>
  )
}
