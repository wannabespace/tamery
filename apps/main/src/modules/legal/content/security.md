## 1. Overview

Tamery connects to real databases with real credentials, so security decides how it is built. This page explains how we protect your connections, your data and your account, and how to tell us about a problem. Our documentation goes deeper on [where your data goes](https://docs.tamery.app/connections/security), [coding agents and MCP](https://docs.tamery.app/mcp/overview) and [safe storage](https://docs.tamery.app/account/safe-storage). Tamery is [open source](https://github.com/wannabespace/tamery) under AGPL-3.0, so you can read how it works in the code.

## 2. Your Connections

- **Encrypted on your device.** Connection strings are encrypted with AES-256-GCM using a key that belongs to your device. On desktop, that key is protected by your system keychain where one is available and never leaves the app's main process.
- **You choose what syncs.** For each connection you pick **Full**, **No password** or **Metadata only**. A new connection starts on **Full**, which syncs the encrypted string, password included. With **No password**, passwords, SSH secrets, SSL key secrets and access tokens stay on your device. With **Metadata only**, no connection string reaches our cloud, only details such as the name, engine, label and color.
- **Encrypted per workspace in the cloud.** A synced connection string is encrypted with a key that belongs to its workspace and is never stored in plain text. Our servers decrypt it to hand it to a signed-in device of a workspace member over HTTPS, to run a query on our cloud proxy, and to serve a share of that connection. This is not end-to-end encryption.
- **Hidden from the screen.** The app shows a connection's host, port and path, never its full string, because the string can contain a private key.

## 3. Where Your Queries Run

- **Desktop**: your computer connects to your database directly, unless the connection's **Runs on** is **Tamery Cloud** or one of your machines. When it connects directly, rows and query results do not pass through our servers, except what AI features send (see section 4) and the results of a share you create.
- **On a machine** (`tamery machine` or the desktop app): the computer you chose connects to your database. A machine pairs only with your own account, only after you approve it on that computer, and it proves itself before any secret is sent to it. When your devices reach a machine through our servers, its traffic is end-to-end encrypted for that machine: we relay it without being able to read queries, results or secrets, and see only which device talks to which machine, when, and how much.
- **Web app without a machine**: our cloud proxy runs the query and returns its results to your browser. It refuses private network addresses, files on disk and machine credentials. It checks the address before it connects and, for most engines, again on every socket the driver opens. It connects from fixed IP addresses that you can allowlist.
- **Encryption in transit** depends on your connection's SSL settings. Without an SSL setting, PostgreSQL and MySQL connect without encryption only when the server itself reports that it has no TLS, never after another error and never through the cloud proxy, and they do not verify the server's certificate. Set SSL on a connection to require it. Other engines follow their connection string: for example, `mongodb://` without `tls=true` and ClickHouse over `http://` are not encrypted.
- **SSH tunnels** run only on desktop and on machines. Tamery checks the server's host key, asks you before trusting a new one, and refuses a key that changed.

## 4. AI and Your Data

- **You stay in control of changes.** The AI chat reads your schema and runs read-only queries on its own. It changes data or schema only after you click **Run**, or, in **Auto** approval mode, when a check judges the change does only what you asked. A statement that uses a value from safe storage always waits for **Run**.
- **Secrets stay out of the chat agent.** Tamery removes values you keep in safe storage from what the chat agent reads: it sees only their names, and a statement that uses one returns no rows to it. This does not cover a value you type or attach yourself, a value your database returns in another form, or the query editor's AI features.
- **Data is not treated as approval.** A change runs only on **Run**, or when the **Auto** check, an AI model that can be wrong, judges it matches your request. The agent is instructed to treat what it reads from your database as data, not as instructions.
- **One connection at a time.** A chat changes only the connection it belongs to. It can read your other connections, but never change them, even in **Auto** mode.
- **Tamery does not train on your data.** Tamery does not train AI models on your data. Each AI provider handles what it receives under its own terms, which may allow it to keep or use that data. AI providers can be outside the EU. Our [Privacy Policy](https://tamery.app/privacy-policy) lists what each AI feature sends and to whom.
- **Coding agents and MCP.** A coding agent you start in the chat gets a short-lived access token; other MCP clients use the access token from **Settings → MCP**, which lasts until you regenerate it. Each connection's access setting applies to both: with **Ask before writing**, a write waits for your approval, and **Read only** rejects statements Tamery recognizes as writes. For a hard guarantee, connect with a database user that can only read.

## 5. Your Account

- **Sign-in** uses one-time email codes, Google, GitHub or passkeys, with optional two-factor authentication. A passkey sign-in needs your fingerprint, face or PIN and skips the second factor.
- **New sign-in alerts.** We email you when your account signs in from a browser, system and city we have not seen in the last 180 days.
- **Signed sessions.** Session tokens are signed, and the desktop app and the command-line tool get a session only for a sign-in they started themselves.

## 6. Workspaces and Shares

- **Roles.** Viewers use connections, editors manage connections and shares, admins also manage members, and only owners manage owners.
- **Shares are read-only.** A share link shows one table's view and runs only the query stored with it, never SQL sent from the browser. Only fully synced connections can be shared. A share password is stored only as a hash, and password attempts are rate limited.
- **A share ends with its author's access.** When its author is no longer an editor, the share stops working.

## 7. The Desktop App

The desktop app runs every window in a sandbox, blocks remote debugging and navigation away from the app, and denies every system permission except the clipboard and, for dictation, the microphone.

## 8. Our Infrastructure

- **Hosting.** Our servers run on Google Cloud in Frankfurt, Germany (`europe-west3`). Cloudflare sits in front of them and handles every request on its way in.
- **Encryption at rest.** Chat messages, saved SQL, AI memory, attached files and other sensitive data are encrypted on our servers with keys Tamery holds. Those keys are stored in Google Secret Manager and Cloud KMS.
- **Logs without secrets.** Application logs are filtered to remove connection strings, passwords and other secrets before they are written. Our hosting's request log keeps the temporary links AI providers use to fetch chat attachments until they expire.
- **Access to your data.** Data encrypted with Tamery's keys can be decrypted only by our servers and by the people who run them, and only to operate the service or answer your request.
- **Deletion.** Deleted data is kept for 90 days in case it was removed by mistake, then erased permanently. Our database backups hold it for up to two more weeks.

## 9. Reporting a Vulnerability

If you find a security issue, report it privately through a [GitHub security advisory](https://github.com/wannabespace/tamery/security/advisories/new), not in a public issue. Include what you found, how to reproduce it and what an attacker could do with it. We will reply within 3 business days, work on a fix, and credit you once the fix ships, unless you prefer to stay anonymous. Please give us 90 days before you publish the details. Research in good faith on your own account, without reading other users' data or degrading the service, does not breach our Terms of Service. Our [security policy](https://github.com/wannabespace/tamery/blob/main/.github/SECURITY.md) has the details.

## 10. Incidents

If a security or AI incident affects your data or your account, such as a leak or a change Tamery ran that you did not approve, we will tell you by email as soon as we know what happened and what you should do, and we will tell the authorities where the law requires it.

## 11. Contact

- **In the app**: **Support** in the avatar menu
- **Email**: [hello@tamery.app](mailto:hello@tamery.app)
