import type { OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js'
import {
  OAuthClientInformationFullSchema,
  OAuthTokensSchema,
} from '@modelcontextprotocol/sdk/shared/auth.js'
import type { McpServerOAuth } from '@tamery/shared/mcp-servers'

const EMPTY: McpServerOAuth = {
  client: null,
  discovery: null,
  startedAt: null,
  state: null,
  tokens: null,
  tokensAt: null,
  verifier: null,
}

const EXPIRY_MARGIN_MS = 60_000

export const isSecureAuthorizationUrl = (url: URL | null) =>
  url?.protocol === 'https:' && !url.username && !url.password

/** WARN(contract): The SDK writes through the provider mid-call; the caller stores `state` after every SDK call, whether it failed or not. */
export const createOAuth = ({
  oauth,
  redirectUrl,
  serverId,
}: {
  oauth: McpServerOAuth | null
  redirectUrl: string
  serverId: string
}) => {
  const state = { ...EMPTY, ...oauth }
  let authorizationUrl: URL | null = null
  const provider: OAuthClientProvider = {
    clientInformation: () =>
      OAuthClientInformationFullSchema.safeParse(state.client).data,
    clientMetadata: {
      client_name: 'Tamery',
      grant_types: ['authorization_code', 'refresh_token'],
      redirect_uris: [redirectUrl],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    codeVerifier: () => state.verifier ?? '',
    // WARN(cast): Stored as the SDK saved it, from the metadata it fetched for this server.
    discoveryState: () =>
      (state.discovery ?? undefined) as ReturnType<
        NonNullable<OAuthClientProvider['discoveryState']>
      >,
    invalidateCredentials: (scope) => {
      if (scope === 'all' || scope === 'client') {
        state.client = null
      }
      if (scope === 'all' || scope === 'tokens') {
        state.tokens = null
        state.tokensAt = null
      }
      if (scope === 'all' || scope === 'verifier') {
        state.verifier = null
      }
      if (scope === 'all' || scope === 'discovery') {
        state.discovery = null
      }
    },
    redirectToAuthorization: (url) => {
      authorizationUrl = url
    },
    redirectUrl,
    saveClientInformation: (client) => {
      state.client = client
    },
    saveCodeVerifier: (verifier) => {
      state.verifier = verifier
    },
    saveDiscoveryState: (discovery) => {
      state.discovery = discovery
    },
    saveTokens: (tokens) => {
      state.tokens = tokens
      state.tokensAt = Date.now()
    },
    state: () => {
      state.state = `${serverId}.${crypto.randomUUID()}`
      state.startedAt = Date.now()
      return state.state
    },
    tokens: () => OAuthTokensSchema.safeParse(state.tokens).data,
  }
  return {
    getAuthorizationUrl: () =>
      isSecureAuthorizationUrl(authorizationUrl) ? authorizationUrl : null,
    isExpired: () => {
      const tokens = OAuthTokensSchema.safeParse(state.tokens).data
      return (
        !!tokens?.expires_in &&
        (state.tokensAt ?? 0) + tokens.expires_in * 1000 - EXPIRY_MARGIN_MS <
          Date.now()
      )
    },
    provider,
    state,
  }
}
