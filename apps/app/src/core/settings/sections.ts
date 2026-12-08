import {
  Activity01Icon,
  AiMagicIcon,
  ChartLineData01Icon,
  ComputerTerminal01Icon,
  CreditCardIcon,
  KeyboardIcon,
  McpServerIcon,
  NoteIcon,
  PaintBoardIcon,
  SafeIcon,
  Settings02Icon,
  SquareLock02Icon,
  UserCircleIcon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { aiProvidersQueryOptions } from '~/core/user/ai-providers'
import { mcpServersQueryOptions } from '~/core/user/mcp-servers'
import { subscriptionsQueryOptions } from '~/core/user/use-subscription'
import { AccountSettings } from '~/modules/account/account-settings'
import { AiUsage } from '~/modules/account/ai-usage'
import { BillingSettings } from '~/modules/account/billing-settings'
import {
  passkeysQuery,
  SecuritySettings,
} from '~/modules/account/security-settings'
import { accountsQuery } from '~/modules/account/sign-in-methods'
import { twoFactorMethodsQuery } from '~/modules/account/two-factor-methods'
import { AgentActivitySettings } from '~/modules/agent-activity/agent-activity-settings'
import { MachineSettings } from '~/modules/machine/machine-settings'
import { McpSettings } from '~/modules/mcp/mcp-settings'

import { AiSettings } from './ai'
import { AppearanceSettings } from './appearance'
import { GeneralSettings } from './general'
import { KeyboardSettings } from './keyboard'
import { SafeStorageSettings } from './safe-storage'
import { SchemaNotesSettings } from './schema-notes'
import { WorkspaceSettings } from './workspace'

// WARN(sync): Keep `keywords` in step with each page's group and row titles, and groups in order, since the sidebar labels a group above its first page.
export const settingsSections = [
  {
    component: AccountSettings,
    group: 'Account',
    icon: UserCircleIcon,
    label: 'Account',
    keywords: [
      'Sessions',
      'Sign out other devices',
      'Devices',
      'Delete account',
    ],
    slug: 'account',
    load: () => queryClient.prefetchQuery(rpc.ListSessions.queryOptions()),
  },
  {
    component: BillingSettings,
    group: 'Account',
    icon: CreditCardIcon,
    label: 'Billing',
    keywords: [
      'Plan',
      'Pro',
      'Team',
      'Seats',
      'Assign a seat',
      'Free',
      'Subscription',
      'Upgrade',
      'Billing',
      'Billing period',
      'Payment method',
      'Free trial',
      'Cancel',
      'Credits',
      'AI credits',
      'Included with Pro',
      'Balance',
      'Add credits',
      'Top up automatically',
      'Auto top-up',
      'Top-ups',
      'Invoices',
    ],
    slug: 'billing',
    load: () =>
      Promise.all([
        queryClient.prefetchQuery(subscriptionsQueryOptions),
        queryClient.prefetchQuery(rpc.GetCredits.queryOptions()),
        queryClient.prefetchQuery(rpc.ListInvoices.queryOptions()),
      ]),
  },
  {
    component: AiUsage,
    group: 'Account',
    icon: ChartLineData01Icon,
    label: 'Usage',
    keywords: [
      'AI usage',
      'By month',
      'Requests',
      'Tokens',
      'Cost',
      'Your key',
    ],
    slug: 'usage',
    load: () =>
      queryClient.prefetchQuery(
        rpc.GetAiUsage.queryOptions({
          input: { from: undefined, to: undefined },
        })
      ),
  },
  {
    component: SecuritySettings,
    group: 'Account',
    icon: SquareLock02Icon,
    label: 'Security',
    keywords: [
      'Sign-in methods',
      'Email',
      'Passkeys',
      'Google',
      'GitHub',
      'Two-factor authentication',
      '2FA',
      'Authenticator app',
      'Backup codes',
    ],
    slug: 'security',
    load: () =>
      Promise.all([
        queryClient.prefetchQuery(passkeysQuery),
        queryClient.prefetchQuery(accountsQuery),
        queryClient.prefetchQuery(twoFactorMethodsQuery),
      ]),
  },
  {
    component: AiSettings,
    group: 'Account',
    icon: AiMagicIcon,
    label: 'AI',
    keywords: [
      'Providers',
      'AI providers',
      'Your own key',
      'API key',
      'Anthropic',
      'OpenAI',
      'Google',
      'OpenRouter',
      'Custom endpoint',
      'OpenAI-compatible',
      'Coding agent',
      'Agent Client Protocol',
      'ACP',
      'Claude Code',
      'Codex',
      'Gemini CLI',
      'Grok Build',
      'Tamery credits',
      'Fallback',
      'Order',
      'Compact at',
    ],
    slug: 'ai',
    load: () =>
      Promise.all([
        queryClient.prefetchQuery(aiProvidersQueryOptions),
        queryClient.prefetchQuery(mcpServersQueryOptions),
      ]),
  },
  {
    component: SafeStorageSettings,
    group: 'Account',
    icon: SafeIcon,
    label: 'Safe storage',
    keywords: [
      'Entries',
      'Secrets',
      'Card number',
      'Sensitive values',
      'Replace value',
    ],
    slug: 'safe-storage',
    load: () => queryClient.prefetchQuery(rpc.ListSafeEntries.queryOptions()),
  },
  {
    component: GeneralSettings,
    group: 'App',
    icon: Settings02Icon,
    label: 'General',
    keywords: [
      ...(window.electron
        ? ['Start at login', 'Open database links in Tamery']
        : []),
      'Share usage analytics',
      'Telemetry',
    ],
    slug: 'general',
  },
  {
    component: AppearanceSettings,
    group: 'App',
    icon: PaintBoardIcon,
    label: 'Appearance',
    keywords: [
      'Theme',
      'Dark mode',
      'Light mode',
      'Transparent background',
      'App icon',
    ],
    slug: 'appearance',
  },
  {
    component: KeyboardSettings,
    group: 'App',
    icon: KeyboardIcon,
    label: 'Keyboard',
    keywords: ['Shortcuts', 'Shortcut hints', 'Hotkeys'],
    slug: 'keyboard',
  },
  ...(window.electron
    ? [
        {
          component: McpSettings,
          group: 'App',
          icon: McpServerIcon,
          label: 'MCP',
          keywords: [
            'Run MCP server',
            'Agents',
            'Clients',
            'Claude Code',
            'Cursor',
            'Access',
          ],
          slug: 'mcp',
        },
        {
          component: AgentActivitySettings,
          group: 'App',
          icon: Activity01Icon,
          label: 'Agent activity',
          keywords: [
            'Activity',
            'Log',
            'Audit',
            'Agents',
            'Calls',
            'Queries',
            'Clear',
          ],
          slug: 'agent-activity',
        },
      ]
    : []),
  {
    component: MachineSettings,
    group: 'App',
    icon: ComputerTerminal01Icon,
    label: 'Machines',
    keywords: [
      'This computer',
      'Your machines',
      'Add a machine',
      'Address for your other computers',
      'Tailscale',
      'Tunnel',
      'Tamery CLI',
    ],
    slug: 'machines',
  },
  {
    component: WorkspaceSettings,
    group: 'Workspace',
    icon: UserGroupIcon,
    label: 'Workspace',
    keywords: [
      'Members',
      'Invite',
      'Invitations',
      'Roles',
      'Rename workspace',
      'Leave workspace',
    ],
    slug: 'workspace',
  },
  {
    component: SchemaNotesSettings,
    group: 'Workspace',
    icon: NoteIcon,
    label: 'Schema notes',
    keywords: ['Notes', 'AI context'],
    slug: 'schema-notes',
  },
]
