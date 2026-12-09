# syntax=docker/dockerfile:1
# WARN(contract): Build with the repo root as the context.

FROM node:24-slim AS build
COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
RUN corepack enable
WORKDIR /app

COPY --parents package.json pnpm-lock.yaml pnpm-workspace.yaml patches apps/*/package.json packages/*/package.json ./
# WARN(engine): The root's install scripts need the full sources, so the install skips scripts and the rebuild runs only the dependencies' own.
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @tamery/share... --filter .
RUN pnpm rebuild --filter @tamery/share... --filter .

COPY . .
WORKDIR /app/apps/share
ARG VITE_PUBLIC_API_URL VITE_PUBLIC_MAIN_URL VITE_PUBLIC_POSTHOG_TOKEN VITE_PUBLIC_PROXY_URL
RUN pnpm run build

FROM oven/bun:1.4.4-slim
WORKDIR /app
COPY --from=build /app/apps/share/.output ./.output
CMD ["bun", ".output/server/index.mjs"]
