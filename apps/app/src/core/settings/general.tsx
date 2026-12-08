import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { isLinux } from '@tamery/ui/utils/os'
import { useSubscription } from 'seitu/react'

import { analyticsStore, posthog } from '~/core/analytics/posthog'

import { ElectronSwitchRow } from './electron-switch-row'

export const GeneralSettings = () => {
  const isAnalyticsOn = useSubscription(analyticsStore)

  return (
    <SettingsGroup>
      {window.electron && !isLinux && (
        <ElectronSwitchRow
          id="open-at-login"
          title="Start at login"
          description="Opens Tamery when you log in to this computer."
          event="open_at_login_toggled"
          get={() => window.electron?.openAtLogin.get()}
          set={(enabled) => window.electron?.openAtLogin.set(enabled)}
        />
      )}
      {window.electron && (
        <ElectronSwitchRow
          id="connection-links-default"
          title="Open database links in Tamery"
          description="PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, ClickHouse and MongoDB links open the matching connection, or a new one filled in from the link."
          event="connection_links_default_toggled"
          get={() => window.electron?.connectionLinks.isDefault()}
          set={(enabled) =>
            window.electron?.connectionLinks.setDefault(enabled)
          }
        />
      )}
      <SettingsRow
        htmlFor="analytics"
        title="Share usage analytics"
        description="Sends usage events, error reports and session recordings to PostHog, linked to your account and with your data masked."
      >
        <Switch
          id="analytics"
          size="sm"
          checked={isAnalyticsOn}
          onCheckedChange={(enabled) => {
            analyticsStore.set(enabled)
            if (enabled) {
              posthog.capture('analytics_enabled')
            }
          }}
        />
      </SettingsRow>
    </SettingsGroup>
  )
}
