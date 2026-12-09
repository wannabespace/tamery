# Monorepo map and dev commands

## Where code goes

- Clients run queries through `apps/proxy`, never `apps/api`.
- `packages/sql` and `packages/mongo` stay Monaco-free; `packages/monaco` binds them and gets app data only as a `QuerySource`.
- `packages/connection` has **no Drizzle** (`packages/db` is cloud PostgreSQL only).
- New AI prompts and models go in `packages/ai` (no db/auth/RPC), not `apps/api`.
- A build's CSP never takes `'unsafe-inline'`: `@tamery/vite-inline-html` hashes inlined scripts.
- `apps/share` holds no data or secrets. A share password goes from the browser to the proxy's `shares.unlock`, never through the site's server; `/deep/share?path=` never redirects to another origin.
- `apps/main` is marketing and auth only.
- Metro imports no Node builtin outside a `.native.ts` seam (`driver.ts`, `loaders.ts`): `shared`'s `*-node` files, `ai/server/`, `local-path`, `local-databases/` and `ssh/` stay out.
- `apps/cli`'s `src/machine/run.ts`, `src/runtime.ts` and their imports also run in Electron: a Bun-only API only inside a call, never at load.
- CLI `<target>` names in `apps/cli/scripts/targets.ts`, `apps/main/public/cli/install.{sh,ps1}` and `apps/cli/npm/tamery.js` change together. Publishing: `apps/cli/RELEASING.md`.
- `motion-panels` is imported only through the kit wrapper (`custom/resizable.tsx`). Test a local build through a `pnpm-workspace.yaml` `overrides` `file:` entry, never `link:` (a second React), dropped before merging.

## Dev commands

- Branch from and target `main`; `conar` is the legacy app's branch, for Conar fixes only.
- `pnpm dev` opens an interactive picker; `pnpm run dev -a` skips it.
- Billing and Postgres executor tests need `TEST_DATABASE_URL` or `pnpm docker:start`.
- A dead backend shows as a **CORS error** (portless's 502). `bun --watch` stays down after a crash and ignores `node_modules`: restart `dev` after installing a package.
- Bun calling a portless HTTPS URL outside `portless run` needs `--use-system-ca`; an Electron utility process needs `NODE_USE_SYSTEM_CA=1`.
- `scripts/setup-dev.ts` creates `.env` files and never overwrites them: to resync, delete and rerun. Cross-service dev URLs never go in `.env`: `setupPortlessEnvs` fills them.
- Icons come only from `pnpm icons` over `brand/`, never edited by hand.
- The dev app pairs only with a machine run from this checkout (`pnpm --filter @tamery/cli tamery machine`); stop an installed one first (same port).

## Deploys

- api and proxy ship production `node_modules` only: anything used at runtime (`drizzle-kit`, driver peers) is a production dependency.
- A new build-time variable gets an `ARG` and a line in `deploy.yml`'s shared `build-args`; a build-time secret gets a secret mount, never an `ARG` (build args land in the image's provenance).
- A service's paths in `.github/deploy-services.yml` cover the root's files, `.dockerignore`, `packages/**`, its own folder and every app it depends on.
- A migration stays compatible with the previous code: that code serves during rollout, and a rollback keeps the migration. A deliberate contract step takes `-- squawk-ignore <rule>`.
- Cloud Run runs job commands without a shell, in the app's folder: never an unfiltered root `pnpm run` there (it installs everything).
- GCP settings change only in `infra/` (OpenTofu), never by hand (`infra/README.md`).

## Opening the running app in a browser

- The dev app is `https://app.local.tamery.app`. `agent-browser` trusts the portless CA but is signed out: behind auth use the user's Chrome through its MCP. Never enter credentials.
- In the user's Chrome these are not app bugs: a hidden MCP tab freezes rAF, transitions and ⌘-hotkeys (check `visibilityState`) and shares the user's localStorage (restore changes); a `useMemoCache` crash after Vite re-optimizes deps clears on reload.
- The desktop app: `electron-drive` skill, never the user's instance.
- An embedded browser pane cannot load portless HTTPS; use `http://localhost:<port>`.
