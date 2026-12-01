## 1. Overview

Tamery connects to real databases with real credentials, so security decides how it is built. This page explains how we protect your connections, your data and your account, and how to tell us about a problem. Our documentation goes deeper on [where your data goes](https://docs.tamery.app/connections/security), [coding agents and MCP](https://docs.tamery.app/mcp/overview) and [safe storage](https://docs.tamery.app/account/safe-storage). Tamery is [open source](https://github.com/wannabespace/tamery) under AGPL-3.0, so you can check every claim here in the code.

## 2. Your Connections

- **Encrypted on your device.** Connection strings are encrypted with AES-256-GCM using a key that belongs to your device. On desktop, that key is protected by your system keychain where one is available and never leaves the app's main process.
- **You choose what syncs.** For each connection you pick **Full**, **No password** or **Metadata only**. A new connection starts on **Full**, which syncs the encrypted string, password included. With **No password**, passwords, SSH secrets, SSL key secrets and access tokens stay on your device. With **Metadata only**, no connection string reaches our cloud, only details such as the name, engine, label and color.
- **Encrypted per workspace in the cloud.** A synced connection string is encrypted with a key that belongs to its workspace and is never stored in plain text. Our servers decrypt it to hand it to a signed-in device of a workspace member over HTTPS, to run a query on our cloud proxy, and to serve a share of that connection. This is not end-to-end encryption.
- **Hidden from the screen.** The app shows a connection's host, port and path, never its full string, because the string can contain a private key.

## 3. Where Your Queries Run

- **Desktop**: your computer connects to your database directly, unless the connection's **Runs on** is **Tamery Cloud** or one of your machines. When it connects directly, rows and query results do not pass through our servers, except the rows the AI chat reads (see section 4) and the results of a share you publish.
- **On a machine** (`tamery machine` or the desktop app): the computer you chose connects to your database. A machine pairs only with your own account, only after you approve it on that computer, and it proves itself before any secret is sent to it.
- **Web app without a machine**: our cloud proxy runs the query and returns its results to your browser. It refuses private network addresses, files on disk and machine credentials. It checks the address before it connects and, for most engines, again on every socket the driver opens. It connects from fixed IP addresses that you can allowlist.
- **Encryption in transit** depends on your connection's SSL settings. Without an SSL setting, PostgreSQL and MySQL connect without encryption only when the server itself reports that it has no TLS, never after another error and never through the cloud proxy, and they do not verify the server's certificate. Set SSL on a connection to require it. Other engines follow their connection string: for example, `mongodb://` without `tls=true` and ClickHouse over `http://` are not encrypted.
- **SSH tunnels** run only on desktop and on machines. Tamery checks the server's host key, asks you before trusting a new one, and refuses a key that changed.

## 4. AI and Your Data

- **You stay in control of changes.** The AI chat reads your schema and runs read-only queries on its own. It changes data or schema only after you click **Run**, or, in **Auto** approval mode, when a check judges the change does only what you asked. A statement that uses a value from safe storage always waits for **Run**.
- **Secrets stay out of AI.** Values you keep in safe storage never reach an AI provider: the agent sees only their names.
- **Data cannot approve a change.** Only **Run** or the **Auto** check can. The agent is instructed to treat what it reads from your database as data, not as instructions.
- **One connection at a time.** A chat changes only the connection it belongs to. It can read your other connections, but never change them, even in **Auto** mode.
- **Tamery does not train on your data.** Tamery does not train AI models on your data. Each AI provider handles what it receives under its own terms, which may allow it to keep or use that data. Our [Privacy Policy](https://tamery.app/privacy-policy) lists what each AI feature sends and to whom.
- **Coding agents and MCP.** A coding agent you start in the chat gets a short-lived access token; other MCP clients use the access token from **Settings → MCP**, which lasts until you regenerate it. Each connection's access setting applies to both: with **Ask before writing**, a write waits for your approval, and **Read only** rejects statements Tamery recognizes as writes. For a hard guarantee, connect with a database user that can only read.

## 5. Your Account

- **Sign-in** uses one-time email codes, Google, GitHub or passkeys, with optional two-factor authentication. A passkey sign-in needs your fingerprint, face or PIN and skips the second factor.
- **New sign-in alerts.** We email you when your account signs in from a device we have not seen before.
- **Signed sessions.** Session tokens are signed, and the desktop app and the command-line tool get a session only for a sign-in they started themselves.

## 6. Workspaces and Shares

- **Roles.** Viewers use connections, editors manage connections and shares, admins also manage members, and only owners manage owners.
- **Shares are read-only.** A share link shows one table's view and runs only the query stored with it, never SQL sent from the browser. Only fully synced connections can be shared. A share password is stored only as a hash, and password attempts are rate limited.
- **A share ends with its author's access.** When its author is no longer an editor, the share stops working.

## 7. The Desktop App

The desktop app runs every window in a sandbox, blocks remote debugging and navigation away from the app, and denies every system permission except the clipboard and, for dictation, the microphone.

## 8. Our Infrastructure

- **Hosting.** Our servers run on Google Cloud in Frankfurt, Germany (`europe-west3`). Cloudflare sits in front of them and handles every request on its way in.
- **Encryption at rest.** Chat messages, saved SQL, schema notes, attached files and other sensitive data are encrypted on our servers with keys Tamery holds. Those keys are stored in Google Secret Manager and Cloud KMS.
- **Logs without secrets.** Application logs are cleaned of connection strings, passwords and other secrets before they are written. Our hosting's request log keeps the temporary links AI providers use to fetch chat attachments until they expire.
- **Deletion.** Deleted data is kept for 90 days in case it was removed by mistake, then erased permanently. Our database backups hold it for up to two more weeks.

## 9. Reporting a Vulnerability

If you find a security issue, report it privately through a [GitHub security advisory](https://github.com/wannabespace/tamery/security/advisories/new), not in a public issue. Include what you found, how to reproduce it and what an attacker could do with it. We will confirm we received it, fix it, and credit you once the fix ships, unless you prefer to stay anonymous. Please give us a reasonable window to fix it before you share the details. Our [security policy](https://github.com/wannabespace/tamery/blob/main/.github/SECURITY.md) has the details.

## 10. Contact

- **In the app**: **Support** in the avatar menu
- **Email**: [hello@tamery.app](mailto:hello@tamery.app)
