import { Predicate } from 'effect'

import { SSH_ELSEWHERE, SSH_TUNNEL_ERROR } from '../ssh/params'
import { getFieldValues } from './cause-chain'
import type { DriverErrorClassification } from './errors'

const CLIENT_CODES = new Set([
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'EAI_AGAIN',
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EPIPE',
  'EPROTO',
  'ERR_SSL_WRONG_VERSION_NUMBER',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'ESOCKETTIMEDOUT',
  'ETIMEDOUT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
])

// WARN(engine): A driver that wraps a socket or TLS failure (tedious, oracledb, a forwarded message) keeps only its text, so these read the message.
const CLIENT_CODE_IN_TEXT = new RegExp(
  `\\b(?<code>${[...CLIENT_CODES].join('|')})\\b`,
  'u'
)
const TLS_FAILURE =
  /self[- ]signed certificate|unable to verify the first certificate|unable to get (?:local )?issuer certificate|certificate has expired|hostname\/ip does not match|wrong[ _]version[ _]number/iu

export const classifyNetwork = (
  chain: object[],
  message: string
): DriverErrorClassification | null => {
  const clientCode =
    getFieldValues(chain, 'code')
      .filter(Predicate.isString)
      .find((code) => CLIENT_CODES.has(code)) ??
    CLIENT_CODE_IN_TEXT.exec(message)?.groups?.code ??
    null
  return clientCode ||
    TLS_FAILURE.test(message) ||
    message.startsWith(SSH_TUNNEL_ERROR) ||
    message === SSH_ELSEWHERE
    ? { clientCode, code: null, tag: 'ConnectionFailed' }
    : null
}
