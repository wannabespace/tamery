import { Button } from '@tamery/ui/components/button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { Link } from '@tanstack/react-router'

import { useSubscription } from '~/core/user/use-subscription'

import { AiUsage } from './ai-usage'
import { ProCredits } from './pro-credits'

export const AiCredits = () => {
  const { subscription, isLoading } = useSubscription()

  return (
    <>
      {isLoading && (
        <SettingsGroup title="AI credits">
          <SettingsRow
            title={<Skeleton className="h-3.5 w-32" />}
            description={<Skeleton className="h-3 w-56" />}
          />
        </SettingsGroup>
      )}
      {!isLoading && subscription && <ProCredits />}
      {!isLoading && !subscription && (
        <SettingsGroup title="AI credits">
          <SettingsRow
            title="AI credits come with Pro"
            description="Pro includes AI every month, and credits keep it going past that."
          >
            <Button
              variant="outline"
              size="sm"
              render={
                <Link to="/settings/$section" params={{ section: 'account' }} />
              }
            >
              See Pro
            </Button>
          </SettingsRow>
        </SettingsGroup>
      )}
      <AiUsage />
    </>
  )
}
