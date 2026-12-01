## 1. Introduction

Tamery ("we," "our," "us"), owned by Wannabe Space, LLC, is a database management application. This Privacy Policy describes what data we collect, how we store and protect it, and what we never touch.

## 2. What We Store

### Account and Session Data

- Name, email address, optional profile photo
- Authentication data: session tokens, login method, IP address, user agent
- Subscription and billing status (processed via Stripe)

### Connection Information

Database connection strings (host, port, type, username, password) are **always encrypted locally** using AES-256-GCM with a key that belongs to your device. By default a connection syncs in full: an encrypted copy of its string, password included, is stored in our cloud infrastructure. Pick **No password** to keep passwords and other secrets on your device, or **Metadata only** to store no connection string in our cloud. You can change this for a connection at any time.

### Chat History

AI conversation history is stored both locally on your device and synced to our cloud servers, encrypted, to enable access across devices. A chat includes the results of the queries the AI agent ran in it, so the rows it read are stored with the chat. Images and PDFs you attach to a message are kept apart from the conversation in our encrypted cloud storage, and are erased with the chat they belong to.

### Analytics

Usage events collected via PostHog (EU servers), linked to your account's ID, email and name. Events carry counts and categories only, never passwords, connection strings, query text or database contents. In the app, session recording is enabled with all database inputs and data masked. You can turn off the app's usage events, error reports and session recording on a device under **Settings → General**. The command-line tool (`tamery`) sends usage events too, without session recording, and sends none while the `DO_NOT_TRACK` environment variable is set. Our website sends page views and account actions (such as sign-in, downloads and plan changes) to PostHog without cookies or device storage and without session recording, and additionally uses DataFast for aggregated traffic analytics (page views, referrers, campaign sources).

## 3. What We Never Store

- **Your database contents** — rows, query results, table data — except the query results the AI agent reads in a chat, which are stored with that chat (see Chat History). On desktop and on a machine, queries run directly between that computer and your database, unless the connection's **Runs on** is **Tamery Cloud**. In the web app without a machine, for a connection that runs on Tamery Cloud, and for a share you publish, Tamery's cloud proxy runs the query and returns its results.
- **Unencrypted credentials** — passwords are never stored in plain text, anywhere.

## 4. What We Send to AI Providers

AI features send an AI provider the data the task needs, including:

- **AI chat**: your messages and attached files, your database schema, your schema notes, and the results of the read-only queries the agent runs on its own to answer you (at most 200 rows and about 60 KB per query). Depending on what you ask, the agent also reads and sends the SQL of your saved queries, the names and engines of your connections, your other chats, a column's most frequent values, query plans, the results of changes you run and of SQL you run from the chat, rows from your other connections, and the instructions of a local skill you invoke. A change to your data or schema runs only after you click **Run**, or, in **Auto** approval mode, after a check sends the statement and your request to an AI provider and judges that it does only what you asked.
- **Query editor and table browser**: the editor's text, your request and your database schema for AI edits, fixes and completions, plus the database's error message for fixes, which can contain values from your rows, and the table's columns for AI filters.
- **Explain with AI**: connection diagnostics with identifiers and secrets removed.
- **Dictation**: your recording.
- **Web search**: the question the agent writes. The agent is instructed never to put your data in it.

Values you keep in safe storage never reach an AI provider. Tamery does not train AI models on your data. Each provider handles what it receives under its own terms.

Who receives it depends on who answers:

- **Tamery credits** (your plan's included AI and AI credits): requests go through **OpenRouter** to the company that makes the model you picked, or the one Auto picks, such as Anthropic, OpenAI, Google, xAI, DeepSeek, Moonshot AI, Alibaba (Qwen), Z.ai, Mistral, MiniMax or Particle, or to a cloud provider that hosts that model. Web search runs through OpenRouter on **Exa**. Query editor completions go from our servers to **Mistral** directly, not through OpenRouter, and move to OpenRouter when Mistral fails.
- **Your own AI providers** (**Settings → Providers**): chat requests go from our servers to the provider you added (Anthropic, OpenAI, Google, OpenRouter or your custom endpoint) under your own agreement with it. When it fails, the chat moves to the next provider in your list. A model you picked moves only to a provider that runs the same model; **Auto** can move to another company's model.
- **Coding agents**: an agent you add in the desktop app runs on your computer under your own account. Tamery does not send its requests; the agent sends your messages to its own provider.

## 5. Third-Party Services

| Service                    | Purpose                                     |
| -------------------------- | ------------------------------------------- |
| OpenRouter                 | Routing AI requests to the model providers  |
| AI model providers (see 4) | AI-powered SQL generation and assistance    |
| Mistral                    | Query editor completions                    |
| Stripe                     | Subscription billing and payment processing |
| PostHog (EU)               | Usage analytics (inputs masked)             |
| DataFast                   | Website traffic analytics (marketing site)  |
| Resend                     | Transactional email delivery                |
| Exa                        | Web search for AI features                  |
| Google Cloud (Frankfurt)   | Hosting, database and file storage          |
| Cloudflare                 | Network and TLS in front of our servers     |
| Google OAuth, GitHub OAuth | Social login                                |

## 6. Authentication Methods

Email sign-in codes, Google OAuth, GitHub OAuth, passkeys, and two-factor authentication (2FA).

## 7. Your Responsibilities — Backups and Risk

**You are solely responsible for maintaining your own backups of your databases and their contents.** We do not back up your database data.

We implement reasonable security measures, but no system is fully secure. **We do not take responsibility for any data loss, corruption, or unauthorized access or leak** — whether on your side, your database provider's side, or our side. You use Tamery at your own risk.

## 8. Your Rights

- **View / Export**: Access your personal data and request a copy
- **Update**: Modify your profile at any time
- **Delete**: Delete your account and all associated data (erased permanently after 90 days, and from our backups within two more weeks, see Data Retention)
- **Remove connections**: Delete individual connection entries
- **Opt out**: Turn off the app's analytics on a device under **Settings → General**
- **Password sync**: Control whether connection passwords are synced to cloud

## 9. Data Retention

- Account data retained while your account is active
- Session tokens expire automatically
- Deleted data (your account, workspaces, connections, saved queries, chats and shares) is kept for 90 days in case it was removed by mistake, then erased permanently; our database backups hold it for up to two more weeks
- Analytics retained for service improvement
- Full deletion available on request

## 10. Contact

- **In the app**: **Support** in the avatar menu, also to report a harmful, wrong or unexpected AI answer
- **Email**: [hello@tamery.app](mailto:hello@tamery.app)
- **X**: [@tamery_app](https://x.com/tamery_app)
- **Website**: [https://tamery.app](https://tamery.app)
