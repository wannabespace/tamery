## 1. Introduction

Tamery ("we," "our," "us"), owned by Wannabe Space, LLC, a Delaware limited liability company with its office at Mykhaila Maksymovycha 28D, Kyiv 03039, Ukraine, is a database management application. This Privacy Policy describes what data we collect, why, how we store and protect it, who receives it, and what you can do about it. Wannabe Space, LLC is the controller of the personal data described here. For the contents of the databases you connect, you decide what Tamery reads, and we process that data only to provide the service to you.

## 2. What We Store

### Account and Session Data

- Name, email address, optional profile photo
- Authentication data: session tokens, login method, passkeys, IP address, user agent, and the browsers and systems you signed in from (to warn you about a sign-in from a new device), kept for 180 days
- Subscription, billing and AI usage: plan, Team seats, AI credits, and the tokens and estimated cost of each AI request (payments are processed by Stripe)
- Messages you send us through **Support**

### Workspace Data

Your workspaces, their members and the emails you invite, saved queries, schema notes, the names of your safe storage entries and their encrypted values, shares, paired machines, and your AI provider keys and endpoint addresses. Saved SQL, schema notes, safe storage values and AI provider keys are encrypted on our servers.

### MCP Servers

The MCP servers of other apps you add to the AI chat: their names and addresses, the headers you enter, the sign-in tokens and app registration Tamery keeps to use them, and the list of their tools, all encrypted on our servers. A server on your computer is kept only by the desktop app on that computer.

### Connection Information

Database connection strings (host, port, type, username, password) are **always encrypted locally** using AES-256-GCM with a key that belongs to your device. By default a connection syncs in full: an encrypted copy of its string, password included, is stored in our cloud infrastructure. That copy is encrypted with a key Tamery holds for your workspace, so our servers can decrypt it to give it to a signed-in member's device. This is not end-to-end encryption. Pick **No password** to keep passwords and other secrets on your device, or **Metadata only** to store no connection string in our cloud. You can change a connection's sync type at any time.

### Chat History

AI conversation history is stored both locally on your device and synced to our cloud servers, encrypted, to enable access across devices. A chat includes the results of the queries the AI agent ran in it and of SQL you ran from it, so the rows they returned are stored with the chat, and so are the summaries of long chats. Images and PDFs you attach to a message are kept apart from the conversation in our encrypted cloud storage, and are erased with the chat they belong to.

### Analytics

Usage events collected via PostHog (EU servers), linked to your account's ID, email and name. Events carry counts and categories only, never passwords, connection strings, query text or database contents. In the app, session recording is on by default; it masks what you type and the parts of the screen that show your data and names. You can turn off the app's usage events, error reports and session recording on a device under **Settings → General**. When our server fails to handle one of your requests, it sends an error report to PostHog linked to your account's ID, with secrets removed from it; that setting does not cover these. The command-line tool (`tamery`) sends usage events too, without session recording, and sends none while the `DO_NOT_TRACK` environment variable is set.

### Our Website

Our website sends page views and account actions (such as sign-in, downloads and plan changes) to PostHog without cookies or device storage and without session recording. It also uses OneDollarStats for aggregated traffic analytics (page views, referrers, campaign sources). Signing in sets a session cookie on `tamery.app` and its subdomains.

## 3. What We Do Not Store

- **Your database contents** (rows, query results, table data), except what an AI chat keeps: the results it read or you ran in it, its summaries, and the schema notes it saved (see Chat History). On desktop and on a machine, queries run directly between that computer and your database, unless the connection's **Runs on** is **Tamery Cloud**. In the web app without a machine, for a connection that runs on Tamery Cloud, and for a share you create, Tamery's cloud proxy runs the query and returns its results; a share's results are cached in memory for a short time.
- **Unencrypted credentials**: we do not store connection passwords in plain text.

## 4. What We Send to AI Providers

AI features send an AI provider the data the task needs, including:

- **AI chat**: your messages and attached files, your database schema, your schema notes, and the results of the read-only queries the agent runs on its own to answer you (at most 200 rows and about 60 KB per query). Depending on what you ask, the agent also reads and sends the SQL of your saved queries, the names and engines of your connections, your other chats, a column's most frequent values, query plans, the results of changes you run and of SQL you run from the chat, rows from your other connections, and the instructions of a local skill you invoke. A long chat is summarized, so the earlier messages and the rows in them are sent again for the summary.
- **Changes in Auto mode**: a change to your data or schema runs only after you click **Run**, or, in **Auto** approval mode, after a check sends the statement, your request and the agent's previous message to an AI model and judges that it does only what you asked. The check is an AI model and can be wrong.
- **Query editor and table browser**: the editor's text, your request, attached screenshots and your database schema for AI edits, fixes and completions, plus the database's error message for fixes, which can contain values from your rows, and the table's columns for AI filters.
- **Explain with AI**: connection diagnostics with identifiers and secrets removed.
- **Dictation**: your recording.
- **Web search**: the question the agent writes. The agent is instructed never to put your data in it.
- **MCP servers**: the names, descriptions and input formats of the tools of every MCP server you turned on go with each chat message.

**Other apps' MCP servers.** When you click **Run** on a call to another app's tool, Tamery sends what the agent wrote, which can include your messages and rows from your databases, to that app's server: from our servers for a public server, or from the desktop app for a server on your computer. What the tool returns is stored with the chat and sent to the AI provider like any other result. Each app handles what it receives under its own terms and your account with it.

**Safe storage.** Tamery removes values you keep in safe storage from what the chat agent reads: the agent sees only their names, and a statement that uses one returns no rows to it. This does not cover a value you type or attach yourself, a value your database returns in another form, or the query editor's AI features.

Tamery does not train AI models on your data. Each provider handles what it receives under its own terms, which may allow it to keep that data for a time.

Who receives it depends on who answers:

- **Tamery credits** (your plan's included AI and AI credits): requests go through **OpenRouter** to the company that makes the model you picked, or the one Auto picks, such as Anthropic, OpenAI, Google, xAI, DeepSeek, Moonshot AI, Alibaba (Qwen), Z.ai, Mistral, MiniMax or Particle, or to a cloud provider that hosts that model. Some steps always use a fixed model, whatever you picked: chat titles and suggested next messages (Anthropic, or Google when it fails), summaries of long chats and web search (Google, or Anthropic when it fails), dictation (Google), and the Auto check (a decision model on OpenRouter, or Anthropic when it fails). Web search runs through OpenRouter on **Exa**. Query editor completions go from our servers to **Mistral** directly, and move to OpenRouter when Mistral fails.
- **Your own AI providers** (**Settings → AI**): chat requests, and the titles, summaries, web search, dictation and Auto check that go with them, go from our servers to the first provider in your list that can do the task (Anthropic, OpenAI, Google, OpenRouter or your custom endpoint) under your own agreement with it. With an Anthropic, OpenAI or Google key, web search uses that provider's own search. When a provider fails, the request moves to the next one in your list, which can be Tamery credits. A model you picked moves only to a provider that runs the same model; **Auto** can move to another company's model. AI edits, fixes, completions, filters and Explain with AI always run on Tamery credits.
- **Coding agents**: an agent you add in the desktop app runs on your computer under your own account. Tamery does not send its requests; the agent sends your messages to its own provider.

## 5. Third-Party Services

| Service                        | Purpose                                              |
| ------------------------------ | ---------------------------------------------------- |
| OpenRouter                     | Routing AI requests to the model providers           |
| AI model providers (see 4)     | AI-powered SQL generation and assistance             |
| Mistral                        | Query editor completions                             |
| Exa                            | Web search for AI features                           |
| Apps whose MCP servers you add | Tool calls you run from the AI chat                  |
| Stripe                         | Subscription billing and payment processing          |
| PostHog (EU)                   | Usage analytics, error reports and session recording |
| OneDollarStats                 | Website traffic analytics (marketing site)           |
| Resend                         | Transactional email and our contact list             |
| ToDesktop                      | Desktop app downloads and updates                    |
| Google Cloud (Frankfurt)       | Hosting, database and file storage                   |
| Cloudflare                     | Network and TLS in front of our servers              |
| Google OAuth, GitHub OAuth     | Social login                                         |

## 6. Why We Use Your Data

- **To provide the service you signed up for**: your account, sync, chats, AI features, billing and support.
- **For our legitimate interests**: keeping Tamery secure, preventing abuse, and improving it through analytics. You can turn the app's analytics off at any time (see Analytics).
- **To meet legal obligations**, such as keeping billing records.

We do not sell your personal information.

## 7. Transfers Outside the EU

Our servers are in the EU, but several of the services above, including AI model providers, OpenRouter, Stripe and Resend, process data in other countries, such as the United States and, for some AI models, China. Sending your data to them is part of providing the service you use. For these transfers we rely on the Standard Contractual Clauses in each service's data processing terms, or on the EU-U.S. Data Privacy Framework where the service is certified.

## 8. Your Responsibilities — Backups and Risk

**You are responsible for maintaining your own backups of your databases and their contents.** We do not back up your database data.

If your databases hold personal data of other people, you are responsible for having the right to send it to AI providers when you use AI features.

We protect personal data with the measures described on our [Security](/security) page. No system is fully secure. If a breach affects your personal data, we will tell you and the authorities as the law requires. Limits on our liability are in our [Terms of Service](/terms-of-service).

## 9. Your Rights

- **Access and export**: ask for a copy of your personal data
- **Correct**: update your profile at any time, or ask us to correct other data
- **Delete**: delete your account and the data stored with it (erased permanently after 90 days, and from our backups within two more weeks, see Data Retention). Billing records we must keep by law, analytics already collected, and copies an AI provider holds under its own terms are not erased by this; ask us to delete your analytics data
- **Object and restrict**: turn off the app's analytics on a device under **Settings → General**, or ask us to stop or limit other processing
- **Control what syncs**: change a connection's sync type, or remove the connection
- **Complain**: contact the data protection authority where you live

Write to us at the contact below to use any of these rights. We answer within one month.

## 10. Data Retention

- Account data is kept while your account is active
- Sessions expire automatically, and the list of devices you signed in from is kept for 180 days
- Deleted data (your account, workspaces, connections, saved queries, chats and shares) is kept for 90 days in case it was removed by mistake, then erased permanently; our database backups hold it for up to two more weeks
- Analytics are kept for service improvement until you ask us to delete them
- Full deletion is available on request

## 11. Children

Tamery is not meant for anyone under 16, and we do not knowingly collect their data.

## 12. Changes

We may update this policy. The date at the top shows the latest version, and we will tell you about a material change by email or in the app before it takes effect.

## 13. Contact

- **In the app**: **Support** in the avatar menu, also to report a harmful, wrong or unexpected AI answer
- **Email**: [hello@tamery.app](mailto:hello@tamery.app)
- **Mail**: Wannabe Space, LLC, Mykhaila Maksymovycha 28D, Kyiv 03039, Ukraine
- **X**: [@tamery_app](https://x.com/tamery_app)
- **Website**: [https://tamery.app](https://tamery.app)
