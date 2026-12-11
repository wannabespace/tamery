import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { UserAvatar } from '@tamery/ui/components/custom/user-avatar'

import { authClient } from '~/core/auth/auth'

export const Profile = () => {
  const { data: session } = authClient.useSession()

  if (!session) {
    return null
  }

  const { email, name } = session.user

  return (
    <SettingsGroup title="Profile">
      <SettingsRow
        icon={
          <span data-mask>
            <UserAvatar className="size-8" user={session.user} />
          </span>
        }
        iconVariant="avatar"
        title={<span data-mask>{name || email}</span>}
        description={name && <span data-mask>{email}</span>}
      />
    </SettingsGroup>
  )
}
