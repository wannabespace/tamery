import { InformationCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AppLogo } from '@tamery/ui/components/brand/app-logo'
import { cn } from '@tamery/ui/utils/cn'

import { ComposerStandIn } from './modules/chat/composer-stand-in'

export const titleBarClassName =
  'flex h-10 shrink-0 items-center border-b border-transparent'

export const bannerClassName = 'relative shrink-0 border-b text-sm'

export const bannerContentClassName =
  'absolute inset-0 flex h-full items-center gap-2 px-4 py-1'

export const bannerTypeClassName = {
  error: 'bg-destructive/5 border-destructive/20',
  info: 'bg-info/5 border-info/20',
  success: 'bg-success/5 border-success/20',
  warning: 'bg-warning/5 border-warning/20',
}

export const resourcePanelClassName =
  'bg-background ring-foreground/4 flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl ring'

export const centeredPageClassName =
  'mx-auto flex min-h-full w-full max-w-2xl flex-col px-6 py-12'

export const settingsPageClassName = 'flex min-h-0 flex-1 p-2 outline-none'

// WARN(sync): Keep w-70 equal to navigatorPanel's defaultSize (modules/navigator/panel.ts), or the panel edge jumps entering Settings.
export const settingsSidebarClassName =
  'flex w-70 shrink-0 flex-col gap-4 pt-0.5 pr-1.5 pl-2 max-md:flex-1'

const ShellFrame = ({
  children,
  id,
}: {
  children: React.ReactNode
  id: string
}) => (
  <div
    className="pointer-events-none fixed inset-0 flex flex-col"
    data-shell
    id={id}
  >
    <div
      aria-hidden
      className={cn(
        titleBarClassName,
        'border-b-border bg-card gap-1.5 [-webkit-app-region:drag]'
      )}
      data-shell-titlebar
    >
      <div className="flex w-full items-center px-2">
        <div className="shrink-0 p-1.5">
          <AppLogo className="text-primary size-4" />
        </div>
      </div>
    </div>
    <div
      aria-hidden
      className={cn(bannerClassName, bannerTypeClassName.info, 'h-8')}
      data-shell-banner
    >
      <div className={bannerContentClassName}>
        <HugeiconsIcon
          icon={InformationCircleIcon}
          strokeWidth={2}
          className="text-info size-4 shrink-0"
        />
        <span className="flex-1 leading-none before:content-(--shell-banner-text)" />
      </div>
    </div>
    {children}
  </div>
)

const ConnectionShell = () => (
  <ShellFrame id="shell-connection">
    <div className="flex min-h-0 flex-1 p-2">
      <div className="h-full shrink-0" data-shell-left />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={resourcePanelClassName}>
          <div className="h-8 shrink-0" />
          <div className="flex min-h-0 flex-1 flex-col" data-shell-chat>
            <ComposerStandIn autoFocus data-shell-composer />
          </div>
        </div>
        <div
          className="flex min-h-0 shrink-0 flex-col pt-1.5"
          data-shell-bottom
        >
          <div className={resourcePanelClassName}>
            <div className="h-8 shrink-0" />
          </div>
        </div>
      </div>
    </div>
  </ShellFrame>
)

const DashboardShell = () => (
  <ShellFrame id="shell-dashboard">
    <div className={centeredPageClassName} />
  </ShellFrame>
)

const SettingsShell = () => (
  <ShellFrame id="shell-settings">
    <div className={settingsPageClassName}>
      <div className={cn(settingsSidebarClassName, 'max-md:hidden')} />
      <div className={resourcePanelClassName} />
    </div>
  </ShellFrame>
)

const AuthShell = () => (
  <div
    aria-hidden
    className="traffic-lights:pt-10 pointer-events-none fixed inset-0 grid lg:grid-cols-2"
    data-shell
    id="shell-auth"
  >
    <div className="bg-body traffic-lights:mt-0 m-2 hidden rounded-2xl lg:block" />
    <div className="absolute inset-x-0 top-0 h-10 [-webkit-app-region:drag]" />
  </div>
)

export const Shells = () => (
  <>
    <AuthShell />
    <DashboardShell />
    <SettingsShell />
    <ConnectionShell />
  </>
)
