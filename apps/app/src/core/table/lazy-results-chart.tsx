import { lazy, Suspense } from 'react'
import type { ComponentProps } from 'react'

const ResultsChart = lazy(async () => {
  const { ResultsChart: Chart } = await import('./results-chart')
  return { default: Chart }
})

export const LazyResultsChart = (
  props: ComponentProps<typeof ResultsChart>
) => (
  <Suspense>
    <ResultsChart {...props} />
  </Suspense>
)
