export { createClient, parseError } from '@clickhouse/client-web'

// WARN(engine): The web client reads `request_timeout: 0` as an instant timeout, so a phone keeps its default.
export const getTransportOptions = () => ({})
