import { useQuery } from '@tanstack/react-query'

import { useLocalMachine } from '~/core/local-machine'
import { useConnectionRunsOn } from '~/core/runtime/machine/pairing'

export const useLocalSkills = (connectionId: string) => {
  const machine = useLocalMachine(useConnectionRunsOn(connectionId))
  const { data = null } = useQuery({
    enabled: !!machine,
    queryFn: () => machine?.listSkills() ?? null,
    queryKey: [...(machine?.queryKey ?? []), 'skills'],
    staleTime: 30_000,
  })
  return {
    outdatedOn: data?.state === 'outdated' ? (machine?.name ?? null) : null,
    skills: data?.state === 'listed' ? data.skills : [],
  }
}
