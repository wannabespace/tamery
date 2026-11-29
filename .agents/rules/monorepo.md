# Monorepo map and dev commands

## Where code goes

`ls apps packages` for the list. Non-obvious placements:

- Clients run queries through `apps/proxy`, never `apps/api`.
- `packages/sql` and `packages/mongo` stay pure and Monaco-free; only `packages/monaco` binds them, and it knows nothing about app data (the app hands in a `SqlSource`).
- `packages/connection` has **no Drizzle** (`packages/db` is cloud PostgreSQL only).
- New AI prompts and models go in `packages/ai` (no db/auth/oRPC), not `apps/api`; named folder barrels only (`code-style.md`).
- `@tamery/vite-inline-html` is app-agnostic (targets from `vite.config.ts`). A build's CSP hashes inlined scripts; `'unsafe-inline'` is dev only.
- `apps/share` holds no data or secrets. A share password goes from the browser to the proxy's `shares.unlock`, never through the site's server; `/deep/share?path=` never redirects to another origin.
- `apps/main` is marketing and auth only.
- `apps/cli` is the **Machine** (`domain.md`). Code desktop bundles (`src/machine/run.ts` and imports) stays runtime-neutral: `srvx`, never `Bun.serve`.
  - `<target>` names come from `scripts/targets.ts`, which the install scripts and `npm/tamery.js` rebuild on their own: change all three together.
  - npm takes trusted publishing only, never a token; each package's `repository.url` must match the repo. A new `@tamery/cli-<target>`: publish an empty `0.0.0` by hand, then `npm trust github @tamery/cli-<target> --file publish-cli.yml --repo wannabespace/tamery --allow-publish`; publish from the workflow within 2 days.
  - Stays `0.99.x` until it and desktop ship 1.0.0 together. Prereleases go to npm `next`, never `latest`.
- `motion-panels` is an external package (`~/Projects/Own/motion-panels`); import the kit wrapper (`packages/ui/src/components/custom/resizable.tsx`), never the package (`tamery-ui` skill). Test local changes with a `pnpm-workspace.yaml` `overrides` `file:` entry never `link:` (bundles a second React); drop it before merging.

## Dev commands

Setup is in `README.md`, commands in the root `package.json`. Not obvious:

- Branch from and target `main`. `conar` is the legacy Conar app: Conar fixes only.
- `pnpm x` picks package and script; `pnpm run dev -a` skips the picker.
- Billing and Postgres executor tests need a real Postgres: `TEST_DATABASE_URL`, else the `docker:start` server.
- `apps/app` runs `bun test --isolate` (`mock.module` leaks across files). A module reading `window` at load gets it set before a dynamic `import()`.
- A dead backend shows as a **CORS error** (portless's 502). `bun --watch` stays down after a crash and ignores `node_modules`: restart `dev` after installing a missing package.
- Bun calling a portless HTTPS URL outside `portless run` needs `--use-system-ca`; an Electron utility process needs `NODE_USE_SYSTEM_CA=1` (it ignores `execArgv`).
- `.env` files are gitignored, created by `scripts/setup-dev.ts`, never overwritten; a worktree copies the main checkout's. To resync, delete and rerun it.
- Cross-service dev URLs never go in `.env`: `setupPortlessEnvs` fills them. Precedence: env var > portless > declared default.
- Icons come only from `pnpm icons` over `brand/` (`icons.config.ts`), never edited by hand.
- The dev app pairs only with a machine run from this checkout (`pnpm --filter @tamery/cli tamery machine`); stop an installed one first (same port).

## Deploys

- Each service builds from `apps/<app>/Dockerfile`, which repeats install steps on purpose. api and proxy ship production `node_modules` only: anything used at runtime (`drizzle-kit`, driver peers) is a production dependency.
- `infra/` (OpenTofu) is the source of truth for the GCP project except images, secret values, Cloudflare and the budget: never change those settings by hand. `infra.yml` applies only plans that just update existing Cloud Run services and jobs; **the owner applies any other plan from Cloud Shell** (OpenTofu 1.13.9, both `TF_VAR_*` set), never a laptop. `sql_authorized_networks` has no default, so a forgotten one is asked for instead of emptying Cloud SQL's networks. The repo and run logs are public.
- Least privilege: `tamery-tofu` only updates Cloud Run; each workflow has its own identity pool; agents' `viewer` key is never made in OpenTofu and gets per-service roles, never basic ones (they expose backups, objects, spending). The state holds the Redis auth string: no default bucket bindings.
- Data copies and checks run as one-off Cloud Run Jobs in the VPC (no public Redis or SQL).
- `deploy.yml` changes only images and moves every job to each new api image. A migration must stay compatible with the previous code (it serves during rollout; rollback keeps the migration); a deliberate contract step takes `-- squawk-ignore <rule>`.
- Cloud Run runs job commands without a shell, in the app's folder. Never run an unfiltered root `pnpm run` there (it installs the whole workspace).
- A new build-time variable gets an `ARG` and a line in the shared `build-args` block; a build-time secret gets a secret mount, never an `ARG`. A service's paths in `.github/deploy-services.yml` are the root's files, `.dockerignore`, `packages/**`, its own folder and every app it depends on (docs also `docs/**`).
- Jobs on the api image: `api-migrate` (runs before api deploys; failure stops it), `api-purge-deleted-records` (daily, `architecture.md` → Deleted records), `api-rotate` (by hand, `apps/api/SECRETS.md`).

Service settings must keep:

- **Instance-based billing for api and proxy, min one api instance** (work runs outside requests). Nothing pings proxy on a schedule.
- **proxy max one instance**: transactions and cancel handles live in its process.
- **Cloud SQL stays `ZONAL`, Redis `BASIC`** (cost); both go down for Sunday 03:00 UTC maintenance, Redis losing its keys.
- **api allows high concurrency** (up to seven sync streams per client) and an hour request timeout.
- **Client IP is `cf-connecting-ip`**, trustworthy only while Cloudflare is the sole way in: load-balancer-only ingress, no default URL, mTLS with this zone's own CA only. A valid `x-proxy-token` skips better-auth's per-IP limit on `/auth/get-session`, or every proxy check would share one bucket.
- **proxy has its own service account** holding only its secret; `guardedForwarding` keeps it off metadata and private ranges. Its Cloud NAT addresses are published in `docs/connections/security.mdx`.

## Opening the running app in a browser

- **`agent-browser`** (global install) trusts the portless CA; dev app `https://app.local.tamery.app`. It is signed out: behind auth use the user's Chrome (`mcp__claude-in-chrome__*`); never enter credentials.
- In the user's Chrome, these look like app bugs and are not: a hidden MCP tab freezes rAF, transitions and ⌘-hotkeys (check `visibilityState` first); it shares localStorage with the user's tab (restore changes, close the tab, ask them to reload); a `useMemoCache` crash after Vite re-optimizes deps clears on reload.
- The desktop app: `electron-drive` skill, never the user's instance.
- An embedded browser pane cannot load portless HTTPS (`net::ERR_BLOCKED_BY_CLIENT`); use `http://localhost:<port>`.
