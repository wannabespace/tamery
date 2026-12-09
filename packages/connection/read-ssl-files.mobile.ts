import { unsupported } from '@tamery/shared/utils/unsupported'

import type { BaseSSLConfig } from './read-ssl-files'

export const readSSLFiles = <T extends BaseSSLConfig>(ssl: T): T =>
  [ssl.cert, ssl.key, ssl.ca].some((file) => typeof file === 'string')
    ? unsupported('A certificate file')()
    : ssl
