import { Spinner } from '@tamery/ui/components/spinner'

export const ROUTE_PENDING_MS = 150

export const RoutePending = () => (
  <div className="text-muted-foreground flex min-h-0 flex-1 items-center justify-center">
    <Spinner />
  </div>
)
