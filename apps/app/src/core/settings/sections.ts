import {
  Activity01Icon,
  AiMagicIcon,
  ComputerTerminal01Icon,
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

import { AccountSettings } from '~/modules/account/account-settings'
import { SecuritySettings } from '~/modules/account/security-settings'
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
      'Invoices',
      'Free trial',
      'Cancel',
      'Sessions',
      'Sign out other devices',
      'Devices',
      'Delete account',
    ],
    slug: 'account',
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
      'AI credits',
      'Add credits',
      'Auto top-up',
      'Usage',
      'Tokens',
    ],
    slug: 'ai',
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
