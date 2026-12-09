// oxlint-disable-next-line unicorn/prefer-node-protocol -- ClickHouse types `http_agent` with `http`, which this program's two @types/node copies (ssh2's and bun's) keep apart from `node:http`
import http from 'http'
import https from 'node:https'
import { createRequire } from 'node:module'
import tls from 'node:tls'

import type * as ClickHouse from '@clickhouse/client'

import type { Destination, Forwarding } from '../../forwarding'

const clickhouse = createRequire(import.meta.url)(
  '@clickhouse/client'
) as typeof ClickHouse

export const { createClient, parseError } = clickhouse

export const getTransportOptions = (url: URL, tunnel: Forwarding | null) => ({
  ...(tunnel && {
    // WARN(engine): The agent's own host and port: a URL without a port means 80 or 443 to the client, never 8123.
    http_agent:
      url.protocol === 'https:'
        ? Object.assign(new https.Agent({ keepAlive: true }), {
            createConnection: (options: tls.ConnectionOptions & Destination) =>
              tls.connect({
                ...options,
                socket: tunnel.socketTo(options),
              }),
          })
        : Object.assign(new http.Agent({ keepAlive: true }), {
            createConnection: (options: Destination) =>
              tunnel.socketTo(options),
          }),
  }),
  request_timeout: 0,
})
