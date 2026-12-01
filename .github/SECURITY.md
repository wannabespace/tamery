# Security

Tamery connects to real databases and holds real credentials, so we take security reports seriously.

## Reporting a vulnerability

Please report privately, not in a public issue. Open a draft advisory under the repo's
[Security tab](https://github.com/wannabespace/tamery/security/advisories/new) and it reaches us directly.

Include what you found, how to reproduce it, and what an attacker could do with it. A proof of concept helps.

We will reply within 3 business days, work on a fix, and credit you once it ships (unless you would rather stay anonymous).

Please give us 90 days to patch before you share the details anywhere. If GitHub is not an option, write to hello@tamery.app.

## Safe harbor

Research in good faith on your own account, without reading other users' data or degrading the service, does not breach our Terms of Service, and we will not take action against you for it.

## Scope

The whole repo is in scope: the app, the desktop app, the API, the proxy, the share site, the CLI and machine, and the MCP server. Anything that leaks a connection
string, decrypts data without the right key, or lets one account reach another's data is exactly what we want to hear about. So is a prompt injection that makes the AI agent change or leak data without your approval.
