import { useQuery } from '@tanstack/react-query'

import { releasesQueryOptions } from '~/core/api'

export const useLatestVersion = () => {
  const { data: releases } = useQuery(releasesQueryOptions)
  const latest = releases?.[0]
  return latest ? latest.name || latest.tagName : null
}
