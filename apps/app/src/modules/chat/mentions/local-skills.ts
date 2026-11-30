import { useQuery } from '@tanstack/react-query'

import { useLocalMachine } from '~/core/local-machine'
import { useConnectionRunsOn } from '~/core/runtime/machine/pairing'

export const useLocalSkills = (connectionId: string) => {
  const machine = useLocalMachine(useConnectionRunsOn(connectionId))
  const { data = [] } = useQuery({
    enabled: !!machine,
    queryFn: () => machine?.listSkills() ?? [],
    queryKey: [...(machine?.queryKey ?? []), 'skills'],
    staleTime: 30_000,
  })
  return data
}
