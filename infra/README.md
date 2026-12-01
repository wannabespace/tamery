# Infrastructure

OpenTofu for the GCP project. `infra/` is the source of truth for everything except images, secret values, Cloudflare and the budget: never change its settings by hand. The repo and workflow logs are public.

## Applying

- `infra.yml` applies only plans that just update existing Cloud Run services and jobs, once the `infra` environment is approved. **The owner applies any other plan from Cloud Shell** (OpenTofu 1.13.9, `TF_VAR_alerts_email` and `TF_VAR_sql_authorized_networks` set), never from a laptop.
- `sql_authorized_networks` has no default, so a forgotten one is asked for instead of emptying Cloud SQL's networks.
- Data copies and checks run as one-off Cloud Run Jobs in the VPC: Redis is private only, and Cloud SQL's public address admits only `sql_authorized_networks`.

## Least privilege

- `tamery-tofu` only updates Cloud Run; each workflow has its own identity pool.
- Agents' `viewer` key is never made in OpenTofu and gets per-service roles, never basic ones (they expose backups, objects and spending).
- The state holds the Redis auth string: no default bucket bindings.

## Service settings

- **Instance-based billing for api and proxy, min one api instance** (work runs outside requests). Nothing pings proxy on a schedule.
- **proxy max one instance**: transactions and cancel handles live in its process.
- **Cloud SQL stays `ZONAL`, Redis `BASIC`** (cost); both go down for Sunday 03:00 UTC maintenance, Redis losing its keys.
- **api allows high concurrency** (up to seven sync streams per client) and an hour request timeout.
- **Client IP is `cf-connecting-ip`**, trustworthy only while Cloudflare is the sole way in: load-balancer-only ingress, no default URL, mTLS with this zone's own CA only. A valid `x-proxy-token` (`PROXY_SHARED_SECRET`) or `x-ssr-token` (`SSR_SHARED_SECRET`, main and share) skips better-auth's per-IP limit on `/auth/get-session`, or every check from one egress address would share one bucket.
- **proxy has its own service account** holding only its secret; `guardedForwarding` keeps it off metadata and private ranges. Its Cloud NAT addresses are published in `docs/connections/security.mdx`; changing them updates that page.
