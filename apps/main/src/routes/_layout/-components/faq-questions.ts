import { PRO_TRIAL_DAYS } from '@tamery/shared/billing/credits'
import { PRO_PLAN, TEAM_PLAN } from '@tamery/shared/billing/plans'
import { FREE_WEEKLY_LIMITS } from '@tamery/shared/billing/usage'

export const FAQ_QUESTIONS = [
  {
    answer:
      'PostgreSQL, TimescaleDB, MySQL, MariaDB, Microsoft SQL Server, Oracle, ClickHouse, MongoDB, SQLite, including SQLite on Turso and Cloudflare D1, and DuckDB, including MotherDuck, in the desktop app, the web app and the CLI. Local SQLite and DuckDB files open in the desktop app, or on the web through tamery machine, and MotherDuck works everywhere.',
    question: 'Which databases does Tamery support?',
  },
  {
    answer:
      'Every connection string is encrypted with a key unique to your workspace. Per connection you choose what syncs: the full string, everything but the password, or only its name.',
    question: 'Where are my connection passwords stored?',
  },
  {
    answer:
      'Yes. The desktop app runs a local proxy, so localhost and private-network databases work without setup. In the browser, run tamery machine from the CLI.',
    question: 'Can I connect to localhost and private databases?',
  },
  {
    answer: `Every database feature, unlimited synced connections, AI diagnosis of a failed connection, ${FREE_WEEKLY_LIMITS.filters} AI filters, ${FREE_WEEKLY_LIMITS.complete} AI SQL completions and ${FREE_WEEKLY_LIMITS.mcp} MCP agent queries a week. With your own Anthropic, OpenAI, Google or OpenRouter key, the AI chat works on Free too, billed by your provider. Pro is $${PRO_PLAN.price.monthly} a month or $${PRO_PLAN.price.yearly} a year, Team is $${TEAM_PLAN.price.monthly} a month or $${TEAM_PLAN.price.yearly} a year for each person, and both start with a ${PRO_TRIAL_DAYS}-day free trial.`,
    question: 'What does the free plan include?',
  },
  {
    answer:
      'The desktop app runs a local MCP server for Claude Code, Cursor and other clients. Per connection you decide whether agents can read, write, or ask you before every write.',
    question: 'Can AI agents use my databases?',
  },
  {
    answer:
      'Yes, under AGPL-3.0. The code, encryption included, is on GitHub for anyone to audit.',
    question: 'Is Tamery open source?',
  },
]
