export const PORTS = {
  DESKTOP_MACHINE: 26_382,
  MACHINE: 26_380,
  MCP: 26_381,
} as const

/** WARN(contract): Not in `./machine`, whose zod schemas would load into the desktop main process at startup. */
export const MACHINE_RPC_PATH = '/rpc'

/** WARN(security): A website rebinding its own domain to 127.0.0.1 arrives with its own Host. */
export const LOOPBACK_HOST = /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u
