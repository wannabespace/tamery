import { router } from 'expo-router'
import type { ReactNode } from 'react'

import type { Availability } from '~/core/connection/availability'
import { AVAILABILITY_LABELS } from '~/core/connection/availability'
import { REFUSALS } from '~/core/engine/errors'
import { EmptyState } from '~/ui/empty-state'
import { Skeleton } from '~/ui/skeleton'

interface ConnectionGateProps {
  availability: Availability
  children: ReactNode
  connectionId: string
}

export const ConnectionGate = ({
  availability,
  children,
  connectionId,
}: ConnectionGateProps) => {
  if (availability.status === 'ready') {
    return children
  }
  if (availability.status === 'resolving') {
    return <Skeleton rows={3} />
  }
  if (availability.status === 'needs-machine') {
    return (
      <EmptyState
        action={{
          label: 'Open Settings',
          onPress: () => router.push('/settings'),
        }}
        description={AVAILABILITY_LABELS['needs-machine'].detail}
        icon="desktopcomputer"
        title={AVAILABILITY_LABELS['needs-machine'].label}
      />
    )
  }
  if (availability.status === 'unsupported') {
    return (
      <EmptyState
        description={REFUSALS[availability.reason]}
        icon="iphone.slash"
        title={AVAILABILITY_LABELS.unsupported.label}
      />
    )
  }

  return (
    <EmptyState
      action={{
        label: 'Set up on this iPhone',
        onPress: () =>
          router.push({
            params: { id: connectionId },
            pathname: '/connection/[id]/details',
          }),
      }}
      description={AVAILABILITY_LABELS[availability.status].detail}
      icon="key"
      title={AVAILABILITY_LABELS[availability.status].label}
    />
  )
}
