# Monorepo map and dev commands

## Where code goes

`ls apps packages` for the list. Non-obvious placements:

- Clients run queries through `apps/proxy`, never `apps/api`.
- `packages/sql` and `packages/mongo` stay pure and Monaco-free; only `packages/monaco` binds them, and it knows nothing about app data (the app hands in a `QuerySource`).
- `packages/connection` has **no Drizzle** (`packages/db` is cloud PostgreSQL only).
- New AI prompts and models go in `packages/ai` (no db/auth/oRPC), not `apps/api`.
- `@tamery/vite-inline-html` stays app-agnostic (targets come from each `vite.config.ts`). A build's CSP never takes `'unsafe-inline'`: inlined scripts are hashed.
- `apps/share` holds no data or secrets. A share password goes from the browser to the proxy's `shares.unlock`, never through the site's server; `/deep/share?path=` never redirects to another origin.
- `apps/main` is marketing and auth only.
- `apps/cli` is the **Machine** (`domain.md`; rules: `security.md` → Machine). The code desktop bundles (`src/machine/run.ts`, `src/runtime.ts` and their imports) stays runtime-neutral (`srvx`; a Bun-only API only inside a call, never at load: the service layers build in Electron).
- CLI `<target>` names live in `apps/cli/scripts/targets.ts`; `apps/main/public/cli/install.{sh,ps1}` and `apps/cli/npm/tamery.js` rebuild them on their own: change them together. Publishing and new target packages: `apps/cli/RELEASING.md`.
- `motion-panels` is an external package: import the kit wrapper (`packages/ui/src/components/custom/resizable.tsx`), never the package. Test a local build through a `pnpm-workspace.yaml` `overrides` `file:` entry, never `link:` (bundles a second React), and drop it before merging.

## Dev commands

Setup is in `README.md`, commands in the root `package.json`. Traps:

- Branch from and target `main`; the `conar` branch is the legacy Conar app and takes Conar fixes only.
- `pnpm dev` opens an interactive picker; `pnpm run dev -a` skips it.
- Billing and Postgres executor tests need a real Postgres: `TEST_DATABASE_URL`, else the `docker:start` server.
- `apps/app` and `apps/desktop` run `bun test --isolate` (`mock.module` leaks across files). A module reading `window` at load gets it set before a dynamic `import()`.
- A dead backend shows as a **CORS error** (portless's 502). `bun --watch` stays down after a crash and ignores `node_modules`: restart `dev` after installing a missing package.
- Bun calling a portless HTTPS URL outside `portless run` needs `--use-system-ca`; an Electron utility process needs `NODE_USE_SYSTEM_CA=1` (it ignores `execArgv`).
- `.env` files are gitignored, created by `scripts/setup-dev.ts` and never overwritten (a worktree copies the main checkout's): to resync, delete them and rerun it.
- Cross-service dev URLs never go in `.env`: `setupPortlessEnvs` fills them (env var > portless > declared default).
- Icons come only from `pnpm icons` over `brand/` (`icons.config.ts`), never edited by hand.
- The dev app pairs only with a machine run from this checkout (`pnpm --filter @tamery/cli tamery machine`); stop an installed one first (same port).

## Deploys

- Each service builds from `apps/<app>/Dockerfile`, which repeats install steps on purpose. api and proxy ship production `node_modules` only: anything used at runtime (`drizzle-kit`, driver peers) is a production dependency.
- A new build-time variable gets an `ARG` and a line in `deploy.yml`'s shared `build-args` block; a build-time secret gets a secret mount, never an `ARG` (build args land in the image's provenance).
- A service's paths in `.github/deploy-services.yml` are the root's files, `.dockerignore`, `packages/**`, its own folder and every app it depends on (docs also `docs/**`).
- A migration stays compatible with the previous code: that code serves during rollout, and a rollback keeps the migration. A deliberate contract step takes `-- squawk-ignore <rule>`.
- Cloud Run runs job commands without a shell, in the app's folder: never an unfiltered root `pnpm run` there (it installs the whole workspace).
- Jobs on the api image: `api-migrate` (runs before api deploys; failure stops it), `api-purge-deleted-records` (daily, `architecture.md` → Deleted records), `api-rotate` (by hand, `apps/api/SECRETS.md`).
- GCP settings change only in `infra/` (OpenTofu), never by hand. Applying plans, least privilege, and the service settings code relies on (one proxy instance, an always-warm api, the client IP header): `infra/README.md`.

## Opening the running app in a browser

- The dev app is `https://app.local.tamery.app`. `agent-browser`, if available, trusts the portless CA but is signed out: behind auth use the user's Chrome through its MCP, if available. Never enter credentials.
- In the user's Chrome, these look like app bugs and are not: a hidden MCP tab freezes rAF, transitions and ⌘-hotkeys (check `visibilityState` first); it shares localStorage with the user's tab (restore changes, close the tab, ask them to reload); a `useMemoCache` crash after Vite re-optimizes deps clears on reload.
- The desktop app: `electron-drive` skill, never the user's instance.
- An embedded browser pane cannot load portless HTTPS (`net::ERR_BLOCKED_BY_CLIENT`); use `http://localhost:<port>`.
