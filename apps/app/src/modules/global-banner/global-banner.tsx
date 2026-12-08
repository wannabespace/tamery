import {
  Alert02Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { GetBanner } from '@tamery/api-contract/banner/get-banner'
import { Button } from '@tamery/ui/components/button'
import { ElapsedSeconds } from '@tamery/ui/components/custom/elapsed-seconds'
import { NumberFlow } from '@tamery/ui/components/custom/number-flow'
import { Spinner } from '@tamery/ui/components/spinner'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useDelay } from '@tamery/ui/hooks/use-delay'
import { cn } from '@tamery/ui/utils/cn'
import { useLiveQuery } from '@tanstack/react-db'
import type { QueryFunctionContext } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import type { Rpc } from 'effect/rpc'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useSubscription } from 'seitu/react'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { Link } from '~/components/link'
import { rpc } from '~/core/api/rpc'
import { useCollections } from '~/core/collections'
import { MAX_RECONNECTION_ATTEMPTS, reconnecting } from '~/core/runtime/query'
import { slowQueries } from '~/core/runtime/slow-queries'
import { BANNER_DISMISSED_KEY, LAST_BANNERS_KEY } from '~/core/storage/keys'
import {
  openedInvitationId,
  useInvitations,
} from '~/core/workspace/invitations'
import {
  bannerClassName,
  bannerContentClassName,
  bannerTypeClassName,
} from '~/shell'
import { useIsOnline } from '~/store'

type BannerItem = NonNullable<Rpc.Success<typeof GetBanner>>[number]

const typeConfig = {
  error: {
    className: bannerTypeClassName.error,
    icon: (
      <HugeiconsIcon
        icon={Alert02Icon}
        strokeWidth={2}
        className="text-destructive size-4 shrink-0"
      />
    ),
  },
  info: {
    className: bannerTypeClassName.info,
    icon: (
      <HugeiconsIcon
        icon={InformationCircleIcon}
        strokeWidth={2}
        className="text-info size-4 shrink-0"
      />
    ),
  },
  success: {
    className: bannerTypeClassName.success,
    icon: (
      <HugeiconsIcon
        icon={CheckmarkCircle02Icon}
        strokeWidth={2}
        className="text-success size-4 shrink-0"
      />
    ),
  },
  warning: {
    className: bannerTypeClassName.warning,
    icon: (
      <HugeiconsIcon
        icon={Alert02Icon}
        strokeWidth={2}
        className="text-warning size-4 shrink-0"
      />
    ),
  },
} satisfies Record<BannerItem['type'], { icon: ReactNode; className: string }>

const INITIAL_DELAY = 1000

const bannerDismissedValue = createWebStorageValue({
  defaultValue: [],
  key: BANNER_DISMISSED_KEY,
  schema: z.array(z.string()),
  type: 'localStorage',
})

const lastBannersValue = createWebStorageValue({
  defaultValue: [],
  key: LAST_BANNERS_KEY,
  schema: z
    .array(z.looseObject({}))
    .readonly()
    .pipe(z.custom<readonly BannerItem[]>()),
  type: 'localStorage',
})

const listQueryOptions = rpc.GetBanner.queryOptions({
  placeholderData: () => lastBannersValue.get(),
})

const bannerQueryOptions = {
  ...listQueryOptions,
  queryFn: async ({ signal }: QueryFunctionContext) => {
    const items = await rpc.GetBanner.call(undefined, { signal })
    lastBannersValue.set(items)
    return items
  },
}

const Banner = ({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) => (
  <motion.div
    initial={{ height: 0, opacity: 0 }}
    animate={{ height: '2rem', opacity: 1 }}
    exit={{ height: 0, opacity: 0 }}
    className={cn(bannerClassName, className)}
  >
    <div className={bannerContentClassName}>{children}</div>
  </motion.div>
)

const DismissButton = ({ id }: { id: string }) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          variant="ghost-tint"
          size="icon-xs"
          aria-label="Dismiss banner"
          onClick={() => bannerDismissedValue.set((state) => [...state, id])}
        />
      }
    >
      <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
    </TooltipTrigger>
    <TooltipContent side="bottom">Dismiss</TooltipContent>
  </Tooltip>
)

const EditConnectionAction = ({ connectionId }: { connectionId: string }) => (
  <Button
    variant="ghost-tint"
    size="xs"
    render={<Link to="/edit/$connectionId" params={{ connectionId }} />}
  >
    Edit connection
    <HugeiconsIcon
      icon={ArrowRight01Icon}
      strokeWidth={2}
      data-icon="inline-end"
    />
  </Button>
)

export const GlobalBanner = () => {
  const { resourceId } = useParams({ strict: false })
  const { connectionsResourcesCollection } = useCollections()
  const { data: resourceRows } = useLiveQuery({
    query: (q) =>
      q
        .from({ r: connectionsResourcesCollection })
        .select(({ r }) => ({ connectionId: r.connectionId, id: r.id })),
  })
  const connectionId = resourceRows.find(
    (row) => row.id === resourceId
  )?.connectionId
  const reconnectingData = useSubscription(reconnecting, {
    selector: (state) =>
      (resourceId &&
        Object.values(state).find((p) => p.resourceId === resourceId)) ||
      null,
  })
  const waitingSince = useSubscription(slowQueries, {
    selector: (state) => (resourceId ? state[resourceId]?.[0] : undefined),
  })
  const isOnline = useIsOnline()
  const dismissed = useSubscription(bannerDismissedValue)
  const delayPassed = useDelay(INITIAL_DELAY)
  const invitation = useInvitations().find(({ id }) => !dismissed.includes(id))

  const { data: serverItems = [] } = useQuery({
    ...bannerQueryOptions,
    enabled: delayPassed,
    refetchInterval: 1000 * 60 * 5,
    select: (bannerItems) =>
      bannerItems.filter((item) => !dismissed.includes(item.text)),
    staleTime: 1000 * 60 * 5,
  })
  const data = isOnline
    ? serverItems
    : [
        {
          dismissible: false,
          text: "You're offline. Your changes are saved and will sync once you're back online. AI features are unavailable.",
          type: 'info',
        } satisfies BannerItem,
        ...serverItems,
      ]

  return (
    <AnimatePresence initial={false} mode="popLayout">
      {data.map((item) => (
        <Banner key={item.text} className={typeConfig[item.type].className}>
          {typeConfig[item.type].icon}
          <span className="flex-1 leading-none">{item.text}</span>
          {item.dismissible && <DismissButton id={item.text} />}
        </Banner>
      ))}
      {invitation && (
        <Banner key={invitation.id} className={typeConfig.info.className}>
          {typeConfig.info.icon}
          <span className="min-w-0 flex-1 truncate leading-none">
            <span data-mask>{invitation.inviterName ?? 'A member'}</span>{' '}
            invited you to{' '}
            <span data-mask className="font-medium">
              {invitation.workspaceName}
            </span>
            .
          </span>
          <Button
            variant="ghost-tint"
            size="xs"
            onClick={() => openedInvitationId.set(invitation.id)}
          >
            View invitation
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              strokeWidth={2}
              data-icon="inline-end"
            />
          </Button>
          <DismissButton id={invitation.id} />
        </Banner>
      )}
      {!reconnectingData && waitingSince !== undefined && (
        <Banner key="slow-query" className={typeConfig.info.className}>
          {typeConfig.info.icon}
          <span className="flex flex-1 items-center gap-2 leading-none">
            <span>The database is taking longer than usual to respond.</span>
            <ElapsedSeconds className="opacity-70" since={waitingSince} />
            <Spinner className="size-3.5" />
          </span>
          {connectionId && <EditConnectionAction connectionId={connectionId} />}
        </Banner>
      )}
      {reconnectingData && (
        <Banner className={typeConfig.warning.className}>
          {typeConfig.warning.icon}
          <span className="flex flex-1 items-center gap-2 leading-none">
            <span>
              Could not connect to the connection. Reconnection attempt{' '}
              <NumberFlow
                value={reconnectingData.attempt}
                suffix={`/${MAX_RECONNECTION_ATTEMPTS}`}
              />
            </span>
            <Spinner className="size-3.5" />
          </span>
          {connectionId && <EditConnectionAction connectionId={connectionId} />}
        </Banner>
      )}
    </AnimatePresence>
  )
}
