import { Spinner } from '@tamery/ui/components/spinner'
import { useQuery } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'

const formatCost = (usd: number) =>
  usd < 0.01 && usd > 0 ? '< $0.01' : `$${usd.toFixed(2)}`

export const ChatCost = ({ chatId }: { chatId: string }) => {
  const { data: cost, isError } = useQuery(
    rpc.GetChatCost.queryOptions({ input: { chatId }, staleTime: 0 })
  )
  return (
    <div className="flex items-baseline justify-between">
      <span className="font-medium">Spent in this chat</span>
      <span className="text-muted-foreground text-xs tabular-nums">
        {isError && 'Couldn’t load'}
        {cost === undefined ? !isError && <Spinner /> : formatCost(cost)}
      </span>
    </div>
  )
}
