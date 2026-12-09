// WARN(engine): The native socket reports a bare string; the drivers and the diagnosis rules read Node's `code` and message, so a known failure is rewritten into them.
const NODE_ERRORS = [
  [/connection refused/iu, 'ECONNREFUSED', 'connect ECONNREFUSED'],
  [/timed out|timeout/iu, 'ETIMEDOUT', 'connect ETIMEDOUT'],
  [/reset by peer|connection reset/iu, 'ECONNRESET', 'read ECONNRESET'],
  [/broken pipe/iu, 'EPIPE', 'write EPIPE'],
  [
    /network is unreachable|network is down/iu,
    'ENETUNREACH',
    'connect ENETUNREACH',
  ],
  [/no route to host|host is down/iu, 'EHOSTUNREACH', 'connect EHOSTUNREACH'],
  [
    /nodename nor servname|not known|unknown host|resolve/iu,
    'ENOTFOUND',
    'getaddrinfo ENOTFOUND',
  ],
  [
    /error -9843/u,
    'ERR_TLS_CERT_ALTNAME_INVALID',
    "Hostname/IP does not match certificate's altnames",
  ],
  [/error -9814/u, 'CERT_HAS_EXPIRED', 'certificate has expired'],
  [/error -9815/u, 'CERT_NOT_YET_VALID', 'certificate is not yet valid'],
  [
    /error -98(?:07|08|12|13)/u,
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'unable to verify the first certificate',
  ],
]

const toNodeError = (raw) => {
  const cause = raw instanceof Error ? raw : new Error(String(raw))
  const found = NODE_ERRORS.find(([pattern]) => pattern.test(cause.message))
  if (!found) {
    return cause
  }
  const [, code, message] = found
  const error = new Error(message, { cause })
  error.code = code
  return error
}

module.exports = { toNodeError }
