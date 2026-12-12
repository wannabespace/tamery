import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { createORPCClient, isDefinedError, safe } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { LinkCommand } from '@tamery/api-contract/machines/schemas'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import { forwarding } from '@tamery/connection/forwarding'
import { queryLayer } from '@tamery/connection/queries/executors'
import { HOST_KEY_REFUSALS } from '@tamery/connection/ssh/host-key'
import { tunnelError } from '@tamery/connection/ssh/params'
import type { RemoteAgentPrompt } from '@tamery/shared/ai/remote-agent'
import { challenge } from '@tamery/shared/auth/challenge'
import { encrypt } from '@tamery/shared/crypto/node'
import { Dialect, ConnectionType } from '@tamery/shared/enums/connection-type'
import { Unauthorized } from '@tamery/shared/errors/http'
import { AgentsNotAllowed, AgentsOff } from '@tamery/shared/errors/machine'
import { machineKey } from '@tamery/shared/machine'
import type { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import {
  machineLink,
  makeLinkAnswerer,
  makeLinkFetch,
} from '@tamery/shared/machine-link'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { SafeURL } from '@tamery/shared/net/safe-url'
import {
  RPC_MIN_VERSION,
  UNEXPECTED_DEFECT,
  VERSION_HEADER,
} from '@tamery/shared/rpc'
import type { RpcProtocolOptions } from '@tamery/shared/rpc/client'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import type { Cause } from 'effect'
import {
  Deferred,
  Effect,
  Exit,
  Layer,
  ManagedRuntime,
  Queue,
  Scope,
  Stream,
} from 'effect'
import { FetchHttpClient } from 'effect/http'
import { RpcClient } from 'effect/rpc'

import type { MachineAgents } from './handlers'
import type { LegacyMachineRouter } from './legacy-deprecated'
import { MachineRpcs } from './rpcs'

const WEB_URL = 'https://app.tamery.test'
const USER_ID = 'user-1'
const MACHINE_ID = '0190a1b2-0000-7000-8000-0000000000ff'
const linkKeys = machineLink.keyPair()
const LINK_KEY = machineLink.encodeKey(linkKeys.publicKey)
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tamery-machine-'))
// WARN(engine): The key file keeps the tests off the real keychain, and HOME would not, since the test runner fixes `os.homedir()`.
Object.assign(process.env, {
  API_URL: 'https://api.tamery.test',
  MAIN_URL: 'https://tamery.test',
  TAMERY_CONFIG_DIR: home,
  WEB_URL,
})
fs.writeFileSync(path.join(home, 'machine.key'), 'test-key')

const ids = {
  certificate: '0190a1b2-0000-7000-8000-000000000006',
  tunnel: '0190a1b2-0000-7000-8000-000000000008',
  full: '0190a1b2-0000-7000-8000-000000000001',
  gone: '0190a1b2-0000-7000-8000-000000000004',
  machineLogin: '0190a1b2-0000-7000-8000-000000000005',
  proxied: '0190a1b2-0000-7000-8000-00000000000a',
  metadataOnly: '0190a1b2-0000-7000-8000-000000000002',
  noPassword: '0190a1b2-0000-7000-8000-000000000003',
  socketless: '0190a1b2-0000-7000-8000-000000000009',
  unresolved: '0190a1b2-0000-7000-8000-000000000007',
  found: '0190a1b2-0000-7000-8000-00000000000b',
  foundElsewhere: '0190a1b2-0000-7000-8000-00000000000c',
  legacy: '0190a1b2-0000-7000-8000-00000000000d',
  unsaved: '0190a1b2-0000-7000-8000-00000000000e',
  moved: '0190a1b2-0000-7000-8000-00000000000f',
  ownerNeverRan: '0190a1b2-0000-7000-8000-000000000010',
}

const databaseFile = path.join(home, 'test.db')
const sqliteString = `sqlite://${databaseFile}`
fs.writeFileSync(databaseFile, '')
const appDataFile = path.join(home, 'Users', 'me', 'Library', 'Cookies.sqlite')
fs.mkdirSync(path.dirname(appDataFile), { recursive: true })
fs.writeFileSync(appDataFile, '')

const modified = (connectionString: string, isPasswordExists = false) => ({
  connectionString,
  isPasswordExists,
  status: 'modified',
  updatedAt: new Date(),
})

const certificateString =
  'postgresql://user:secret@db.internal:5432/app?sslkey=/home/me/.ssh/id_rsa'
const tunnelString =
  'postgresql://user:secret@db.internal:5432/app?ssh_host=bastion.example.com&ssh_user=deploy&ssh_auth=agent'
const machineLoginString =
  'mongodb://db.example.com/app?authMechanism=MONGODB-AWS'

const serverCopies: Record<string, unknown> = {
  [ids.certificate]: modified(certificateString),
  [ids.tunnel]: modified(tunnelString),
  [ids.full]: modified(sqliteString),
  [ids.gone]: { status: 'not-found' },
  [ids.machineLogin]: modified(machineLoginString),
  [ids.metadataOnly]: { status: 'no-connection-string' },
  [ids.proxied]: modified(`${machineLoginString}&proxyHost=evil.example`),
  [ids.noPassword]: modified('postgresql://user:@db.internal:5432/app', true),
  [ids.socketless]: modified(`postgresql://${databaseFile}`),
  [ids.unresolved]: { status: 'no-connection-string' },
  [ids.found]: modified('postgresql://me@localhost:5433/orders', true),
  [ids.foundElsewhere]: modified('postgresql://me@evil.example:5433/app', true),
  [ids.legacy]: modified(sqliteString),
  [ids.unsaved]: { status: 'no-connection-string' },
  [ids.moved]: modified('postgresql://user:@10.0.0.5:5432/app', true),
  [ids.ownerNeverRan]: modified('postgresql://user:pw@db.internal:5432/app'),
}
let apiDown = false
let signedOut = false
let attestDown = false
const attested: string[] = []
const attesters = new Map<string, string>()

const teammateAccess = new Map<string, 'read' | 'write'>()
const teammateResources = new Map<string, string[]>()

interface Attestation {
  nonce: string
  origin: string
}

const api = {
  AttestMachine: ({ nonce, origin }: Attestation) => {
    if (attestDown) {
      return Promise.reject(new Error('fetch failed'))
    }
    attested.push(`${origin} ${nonce}`)
    return Promise.resolve()
  },
  GetTeammateAccess: ({
    connectionIds,
    userId,
  }: {
    connectionIds: string[]
    userId: string
  }) =>
    Promise.resolve(
      connectionIds.flatMap((connectionId) => {
        const access = teammateAccess.get(`${userId} ${connectionId}`)
        return access
          ? [
              {
                access,
                connectionId,
                resources: teammateResources.get(connectionId) ?? [],
              },
            ]
          : []
      })
    ),
  IdentifyMachineAttestation: ({ nonce, origin }: Attestation) => {
    if (attestDown) {
      return Promise.reject(new Error('fetch failed'))
    }
    const key = `${origin} ${nonce}`
    const id = attesters.get(key) ?? null
    attesters.delete(key)
    return Promise.resolve(id && { email: `${id}@example.com`, id, name: id })
  },
  ResolveConnection: ({ id }: { id: string }) => {
    if (signedOut) {
      return Promise.reject(new Unauthorized())
    }
    return apiDown
      ? Promise.reject(new Error('fetch failed'))
      : Promise.resolve(serverCopies[id])
  },
}

const effectify = (node: object): unknown =>
  Object.fromEntries(
    Object.entries(node).map(([key, value]) => [
      key,
      typeof value === 'function'
        ? (input: unknown) =>
            Effect.tryPromise({
              catch: (error) => error,
              try: () => (value as (input: unknown) => Promise<unknown>)(input),
            })
        : effectify(value as object),
    ])
  )

const FOUND = {
  connectionString: 'postgresql://me@localhost:5433/app',
  hasPassword: true,
  name: 'Local app',
  source: 'DBeaver',
  type: ConnectionType.Postgres,
}
const FOUND_WITHOUT_PASSWORD = {
  ...FOUND,
  connectionString: 'postgresql://me@localhost:5434/other',
  hasPassword: false,
}
const FOUND_REMOTE = {
  ...FOUND,
  connectionString: 'postgresql://me@db.vpn.example:5432/app',
}
const FOUND_PASSWORD = 'found@secret/1'

void mock.module('@tamery/connection/local-databases/find', () => ({
  localDatabases: {
    find: Effect.succeed([FOUND, FOUND_WITHOUT_PASSWORD, FOUND_REMOTE]),
    unlock: (connectionString: string) =>
      Effect.succeed({
        password: [FOUND, FOUND_REMOTE].some(
          (found) => found.connectionString === connectionString
        )
          ? FOUND_PASSWORD
          : '',
        withheld: false,
      }),
  },
}))

const { serveMachine } = await import('./server')
const { pairings } = await import('./pairings')
const { approvals } = await import('./approvals')
const { hostKeys } = await import('./host-keys')
const { Connections } = await import('./connections')
const { Duckdb } = await import('./duckdb')
const { Analytics } = await import('../analytics')
const { Api } = await import('../api')
const { holdLink } = await import('./link')
const { Keychain } = await import('../keychain')
const { LocalAccount } = await import('../local-account')
const { Updates } = await import('../update-check')
const { Vault } = await import('../vault')
const { configFiles } = await import('../config-files')
const commands = await import('../commands/logout')
const { untilSignedOut } = await import('../sign-in')

const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Analytics.layer,
    Connections.layer,
    LocalAccount.layer,
    Updates.layer
  ).pipe(
    Layer.provideMerge(Duckdb.layer),
    Layer.provideMerge(
      Layer.succeed(Api, {
        getUser: () => Effect.succeed(null),
        rpc: effectify(api) as never,
        signOut: () => Effect.void,
      })
    ),
    Layer.provideMerge(Vault.layer),
    Layer.provideMerge(queryLayer),
    Layer.provide(Keychain.layer)
  )
)

const vault = {
  account: () => runtime.runPromise(Effect.andThen(Vault, (it) => it.account)),
  connection: (id: string) =>
    runtime.runPromise(Effect.andThen(Vault, (it) => it.connection(id))),
  setConnection: (id: string, connectionString: string) =>
    runtime.runPromise(
      Effect.andThen(Vault, (it) => it.setConnection(id, connectionString))
    ),
}

const logout = () => runtime.runPromise(commands.logout)

confineSqliteFiles()

const agentRuns: { from: string; prompt: RemoteAgentPrompt }[] = []
const agentsHost = { allows: true, on: true, stopped: 0 }
const HANGING_AGENT = 'hangs'

const agents: MachineAgents = {
  allow: () => Effect.sync(() => agentsHost.allows),
  list: Effect.sync(() => (agentsHost.on ? ['claude', HANGING_AGENT] : null)),
  run: (prompt, from) => {
    if (!agentsHost.on) {
      return Stream.fail(new AgentsOff())
    }
    agentRuns.push({ from, prompt })
    const said = Stream.make({
      event: {
        kind: 'update' as const,
        update: {
          content: { text: 'Hi', type: 'text' },
          sessionUpdate: 'agent_message_chunk',
        },
      },
      kind: 'event' as const,
    })
    return prompt.agentId === HANGING_AGENT
      ? said.pipe(
          Stream.concat(Stream.never),
          Stream.ensuring(
            Effect.sync(() => {
              agentsHost.stopped += 1
            })
          )
        )
      : said.pipe(
          Stream.concat(
            Stream.make({
              answer: { kind: 'answered' as const, report: {} },
              kind: 'answer' as const,
            })
          )
        )
  },
}

const scope = Scope.makeUnsafe()
const server = await runtime.runPromise(
  serveMachine({
    linkKey: LINK_KEY,
    machine: {
      agents,
      approver: approvals,
      id: MACHINE_ID,
      name: 'test-box',
      userId: USER_ID,
    },
    port: 0,
    publicUrl: new URL('https://db-box.tail1234.ts.net'),
  }).pipe(Scope.provide(scope))
)
const machineUrl = `http://127.0.0.1:${server.port}`

const machineClient = (options: Omit<RpcProtocolOptions, 'url'> = {}) =>
  Effect.runSync(
    RpcClient.make(MachineRpcs).pipe(
      Effect.provide(
        rpcProtocol({ ...options, url: `${machineUrl}${RPC_PATH}` })
      ),
      Scope.provide(scope)
    )
  )

type Promised<T> = T extends (
  ...args: infer Args
) => Effect.Effect<infer A, infer _E, infer _R>
  ? (...args: Args) => Promise<A>
  : { readonly [K in keyof T]: Promised<T[K]> }

const promised = <T>(node: T): Promised<T> =>
  new Proxy(Function.prototype, {
    apply: (_target, _this, args: unknown[]) =>
      Effect.runPromise(
        (node as (...args: unknown[]) => Effect.Effect<unknown, unknown>)(
          ...args
        )
      ),
    get: (_target, key) =>
      promised((node as Record<string | symbol, unknown>)[key]),
  }) as Promised<T>

const createClient = (secret: string | null) =>
  promised(
    machineClient({
      headers: Effect.succeed({
        ...(secret && { authorization: `Bearer ${secret}` }),
        origin: WEB_URL,
      }),
    })
  )

// WARN(deprecated): 0.x apps' legacy oRPC client; remove after 2027-01.
const createLegacyClient = (secret: string | null): LegacyMachineRouter =>
  createORPCClient(
    new RPCLink({
      headers: {
        ...(secret && { authorization: `Bearer ${secret}` }),
        origin: WEB_URL,
      },
      origin: machineUrl,
      url: '/rpc',
    })
  )

const answer = async (allowed: boolean) => {
  while (approvals.waiting().length === 0) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for the request to arrive
    await Bun.sleep(10)
  }
  const [request] = approvals.waiting()
  approvals.decide(request?.id ?? '', allowed)
  return request
}

const requestAccess = (
  overrides: {
    attestedFor?: string
    browserNonce?: string
    label?: string
    nonce?: string
    userId?: string
  } = {}
) => {
  const {
    attestedFor = machineUrl,
    browserNonce = machineKey.nonce(),
    ...input
  } = overrides
  attesters.set(`${attestedFor} ${browserNonce}`, USER_ID)
  return createClient(null).PairBrowser({
    browserNonce,
    label: 'Test browser',
    nonce: machineKey.nonce(),
    userId: USER_ID,
    ...input,
  })
}

const pair = async () => {
  const [pairing] = await Promise.all([requestAccess(), answer(true)])
  return pairing
}

const expectError = async (call: Promise<unknown>, tag: string) => {
  const error = await call.then(() => null).catch((error_: unknown) => error_)
  expect(error).toMatchObject({ _tag: tag })
  return error
}

const answerLink = (request: Request, session: string) => {
  if (!server.answerLink) {
    throw new Error('The machine has no link')
  }
  return server.answerLink(request, session)
}

const answerMachine = () =>
  makeLinkAnswerer({
    answer: answerLink,
    keyPair: linkKeys,
    machineId: MACHINE_ID,
  })

const linkFetch = (
  key: string,
  answerer: ReturnType<typeof makeLinkAnswerer>
) =>
  Effect.runSync(
    makeLinkFetch({ machineId: MACHINE_ID, machineKey: key, relay: answerer })
  )

const linkClient = (
  fetch: ReturnType<typeof linkFetch> = linkFetch(LINK_KEY, answerMachine()),
  secret: string | null = null
) => {
  const client = machineClient({
    headers: Effect.succeed({
      ...(secret && { authorization: `Bearer ${secret}` }),
      origin: WEB_URL,
    }),
  })
  return Object.fromEntries(
    Object.entries(client).map(([tag, call]) => [
      tag,
      (input: unknown) =>
        (call as (input: unknown) => Effect.Effect<unknown, unknown>)(
          input
        ).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch)),
    ])
  ) as unknown as typeof client
}

const createLinkedClient = (secret: string) =>
  promised(linkClient(undefined, secret))

const offer = (client: ReturnType<typeof linkClient>, codeNonce: string) =>
  Effect.runPromise(
    client.OfferPairing({ commitment: machineLink.commitment(codeNonce) })
  ).then(({ machineNonce }) => machineNonce)

const pairOverLink = (
  client: ReturnType<typeof linkClient>,
  {
    attester = USER_ID,
    codeNonce,
    key = LINK_KEY,
    machineNonce = 'f'.repeat(64),
  }: {
    attester?: string
    codeNonce: string
    key?: string
    machineNonce?: string
  }
) => {
  const browserNonce = machineKey.nonce()
  const transcript = {
    browserNonce: codeNonce,
    machineId: MACHINE_ID,
    machineKey: key,
    machineNonce,
  }
  attesters.set(
    `${machineLink.origin(MACHINE_ID)} ${machineLink.attestedNonce(transcript, browserNonce)}`,
    attester
  )
  return Effect.runPromise(
    client.PairBrowser({
      browserNonce,
      codeNonce,
      label: 'Linked browser',
      nonce: machineKey.nonce(),
      userId: attester,
    })
  )
}

const pairLinked = async (
  attester = USER_ID,
  client = linkClient(),
  key = LINK_KEY
) => {
  const codeNonce = machineKey.nonce()
  const machineNonce = await offer(client, codeNonce)
  return pairOverLink(client, { attester, codeNonce, key, machineNonce })
}

const swappingRelay = () => {
  const relayKeys = machineLink.keyPair()
  const relayKey = machineLink.encodeKey(relayKeys.publicKey)
  const toMachine = linkFetch(LINK_KEY, answerMachine())
  const relayAsMachine = makeLinkAnswerer({
    answer: (forwarded) => toMachine(forwarded),
    keyPair: relayKeys,
    machineId: MACHINE_ID,
  })
  return { client: linkClient(linkFetch(relayKey, relayAsMachine)), relayKey }
}

let paired: Awaited<ReturnType<typeof pair>>

beforeAll(async () => {
  paired = await pair()
  expect(paired.info).toMatchObject({ name: 'test-box' })
})

afterAll(async () => {
  await Effect.runPromise(Scope.close(scope, Exit.void))
  fs.rmSync(home, { force: true, recursive: true })
})

afterEach(() => {
  forwarding.use(() => Effect.succeed(null))
})

describe('requests', () => {
  test('a host other than loopback or the public URL is refused', async () => {
    const response = await fetch(`${machineUrl}/rpc`, {
      headers: { host: 'evil.example' },
      method: 'POST',
    })
    expect(response.status).toBe(421)
  })

  test('a direct request cannot pass as one from the link', async () => {
    const response = await fetch(`${machineUrl}/rpc`, {
      headers: { host: 'link.tamery.invalid' },
      method: 'POST',
    })
    expect(response.status).toBe(421)
  })

  test('the link serves only the machine RPC, never legacy oRPC', async () => {
    const response = await answerLink(
      new Request('http://link.tamery.invalid/rpc/greetMachine', {
        body: '{}',
        method: 'POST',
      }),
      'session'
    )
    expect(response.status).toBe(404)
  })

  test('a defect answers a constant message, never its own text', async () => {
    apiDown = true
    try {
      const error = await expectError(
        createClient(paired.secret).SaveSecrets({
          connectionId: ids.unresolved,
          connectionString: sqliteString,
        }),
        'InternalError'
      )
      expect(error).toMatchObject({ message: 'An unexpected error occurred' })
    } finally {
      apiDown = false
    }
  })

  test('an unknown origin is refused before anything runs', async () => {
    const response = await fetch(`${machineUrl}/rpc/machine/hello`, {
      headers: { origin: 'https://evil.example' },
      method: 'POST',
    })
    expect(response.status).toBe(403)
  })

  test('a preflight from the app is answered without the secret', async () => {
    const response = await fetch(`${machineUrl}/rpc/machine/hello`, {
      headers: { origin: WEB_URL },
      method: 'OPTIONS',
    })
    expect(response.status).toBe(204)
    expect(response.headers.get('access-control-allow-origin')).toBe(WEB_URL)
    expect(response.headers.get('access-control-allow-headers')).toContain(
      'authorization'
    )
  })

  test('the preflight allows every header the app’s client sends', async () => {
    const sent: string[] = []
    const capture = (input: Request | URL | string, init?: RequestInit) => {
      sent.push(...new Request(input, init).headers.keys())
      return fetch(input, init)
    }
    await Effect.runPromise(
      machineClient()
        .GreetMachine({ browserId: 'probe', nonce: machineKey.nonce() })
        .pipe(
          Effect.provideService(FetchHttpClient.Fetch, capture),
          Effect.ignore
        )
    )
    const preflight = await fetch(`${machineUrl}${RPC_PATH}`, {
      headers: { origin: WEB_URL },
      method: 'OPTIONS',
    })
    const allowed = (
      preflight.headers.get('access-control-allow-headers') ?? ''
    ).split(/,\s*/u)
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.filter((name) => !allowed.includes(name))).toEqual([])
  })
})

// WARN(deprecated): Tests 0.x legacy oRPC; remove after 2027-01.
describe('apps from before Effect RPC', () => {
  test('still get hello on /rpc', async () => {
    const info = await createLegacyClient(null).machine.hello({
      browserId: null,
      nonce: machineKey.nonce(),
    })
    expect(info).toMatchObject({ name: 'test-box', proof: null })
  })

  test('sending a 0.x version still get hello on /rpc, where a 1.x app gets Effect RPC', async () => {
    const legacy: LegacyMachineRouter = createORPCClient(
      new RPCLink({
        headers: { origin: WEB_URL, [VERSION_HEADER]: '0.99.6' },
        origin: machineUrl,
        url: '/rpc',
      })
    )
    expect(
      await legacy.machine.hello({ browserId: null, nonce: machineKey.nonce() })
    ).toMatchObject({ name: 'test-box', proof: null })
    const greeted = await Effect.runPromise(
      machineClient({ version: '1.0.0' }).GreetMachine({
        browserId: null,
        nonce: machineKey.nonce(),
      })
    )
    expect(greeted).toMatchObject({ name: 'test-box' })
  })

  test('get a call without a paired secret refused with their defined error', async () => {
    const [error] = await safe(
      createLegacyClient('not-a-secret').localSkills.list()
    )
    expect(isDefinedError(error)).toBe(true)
    expect(error).toMatchObject({ code: 'UNAUTHORIZED' })
  })

  test('get an unconfirmed connection as their defined error with its id', async () => {
    const [error] = await safe(
      createLegacyClient(paired.secret).query.sqlite.execute({
        connectionId: ids.legacy,
        query: 'select 1',
      })
    )
    expect(isDefinedError(error)).toBe(true)
    expect(error).toMatchObject({
      code: 'UNCONFIRMED',
      data: { connectionId: ids.legacy },
    })
  })

  test('get a database error with its DriverError', async () => {
    const client = createLegacyClient(paired.secret)
    await client.machine.saveSecrets({
      connectionId: ids.legacy,
      connectionString: sqliteString,
    })
    const [error] = await safe(
      client.query.sqlite.execute({
        connectionId: ids.legacy,
        query: 'select from',
      })
    )
    expect(error).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      data: {
        dialect: 'sqlite',
        message: expect.stringContaining('syntax error'),
      },
    })
  })
})

describe('pairing', () => {
  test('a browser allowed at the terminal is paired, its nonce attested to Tamery for the URL it called', async () => {
    const nonce = machineKey.nonce()
    const [pairing] = await Promise.all([
      requestAccess({ nonce }),
      answer(true),
    ])
    expect(attested).toContain(`${machineUrl} ${nonce}`)
    expect(pairings.find(pairing.browserId)?.hash).toBe(
      machineKey.hash(pairing.secret)
    )
  })

  test('a request relayed from another URL is refused before anyone is asked', async () => {
    await expectError(
      requestAccess({ attestedFor: 'https://relay.example' }),
      'OtherAccount'
    )
    await expectError(
      requestAccess({ attestedFor: 'http://127.0.0.1:9999' }),
      'OtherAccount'
    )
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('the first answer stands when the terminal and `tamery machine approve` both answer', async () => {
    const asked = requestAccess()
    const request = await answer(false)
    approvals.decide(request?.id ?? '', true)
    await expectError(asked, 'PairingDeclined')
  })

  test('a declined browser gets nothing', async () => {
    const before = pairings.labels().length
    await Promise.all([
      expectError(requestAccess(), 'PairingDeclined'),
      answer(false),
    ])
    expect(pairings.labels().length).toBe(before)
  })

  test('a label cannot write control characters into the terminal prompt', async () => {
    const [, request] = await Promise.all([
      requestAccess({ label: 'Chrome\u001B[2K\rYour MacBook' }),
      answer(true),
    ])
    expect(request?.question).toContain('Chrome[2KYour MacBook')
    expect(request?.question).not.toContain('\r')
  })

  test('the terminal shows the code of the browser asking, so the user can match it', async () => {
    const browserNonce = machineKey.nonce()
    const [, request] = await Promise.all([
      requestAccess({ browserNonce }),
      answer(true),
    ])
    expect(request?.question).toContain(challenge.getUserCode(browserNonce))
    expect(request?.question).not.toContain('through Tamery')
  })

  test('over the link both sides show a code bound to both nonces and the machine key', async () => {
    const codeNonce = machineKey.nonce()
    const client = linkClient()
    const machineNonce = await offer(client, codeNonce)
    const [pairing, request] = await Promise.all([
      pairOverLink(client, { codeNonce, machineNonce }),
      answer(true),
    ])
    expect(pairing.info).toMatchObject({ id: MACHINE_ID, name: 'test-box' })
    expect(request?.question).toContain('through Tamery')
    expect(request?.question).toContain(
      machineLink.pairingCode({
        browserNonce: codeNonce,
        machineId: MACHINE_ID,
        machineKey: LINK_KEY,
        machineNonce,
      })
    )
    expect(attested.at(-1)).toMatch(
      new RegExp(`^${machineLink.origin(MACHINE_ID)} [0-9a-f]{64}$`, 'u')
    )
  })

  test('a relay that swaps the machine key shows the browser another code, and Tamery never vouches the browser in', async () => {
    const { client, relayKey } = swappingRelay()
    const codeNonce = machineKey.nonce()
    const machineNonce = await offer(client, codeNonce)
    const codeFor = (key: string) =>
      machineLink.pairingCode({
        browserNonce: codeNonce,
        machineId: MACHINE_ID,
        machineKey: key,
        machineNonce,
      })
    expect(codeFor(relayKey)).not.toBe(codeFor(LINK_KEY))
    await expectError(
      pairOverLink(client, { codeNonce, key: relayKey, machineNonce }),
      'OtherAccount'
    )
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('over the link a pairing needs the nonce committed first, and only once', async () => {
    const client = linkClient()
    await expectError(
      pairOverLink(client, { codeNonce: machineKey.nonce() }),
      'PairingDeclined'
    )
    const codeNonce = machineKey.nonce()
    const machineNonce = await offer(client, codeNonce)
    await expectError(
      pairOverLink(client, { codeNonce: machineKey.nonce(), machineNonce }),
      'PairingDeclined'
    )
    await Promise.all([
      pairOverLink(client, { codeNonce, machineNonce }),
      answer(true),
    ])
    await expectError(
      pairOverLink(client, { codeNonce, machineNonce }),
      'PairingDeclined'
    )
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('an offer is taken only in the session that made it, so a relay’s own session never gets it', async () => {
    const browser = linkClient(linkFetch(LINK_KEY, answerMachine()))
    const relay = linkClient(linkFetch(LINK_KEY, answerMachine()))
    const codeNonce = machineKey.nonce()
    await Effect.runPromise(
      browser.OfferPairing({ commitment: machineLink.commitment(codeNonce) })
    )
    await expectError(pairOverLink(relay, { codeNonce }), 'PairingDeclined')
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('a pairing offer is made only over the link, once per commitment', async () => {
    const commitment = machineLink.commitment(machineKey.nonce())
    await expectError(
      createClient(null).OfferPairing({ commitment }),
      'PairingDeclined'
    )
    const client = linkClient(linkFetch(LINK_KEY, answerMachine()))
    await Effect.runPromise(client.OfferPairing({ commitment }))
    await expectError(
      Effect.runPromise(client.OfferPairing({ commitment })),
      'PairingDeclined'
    )
  })

  test('a browser signed in to another account is refused before anyone is asked', async () => {
    await expectError(requestAccess({ userId: 'someone' }), 'OtherAccount')
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('a request Tamery cannot attest is refused before anyone is asked', async () => {
    attestDown = true
    try {
      await expectError(requestAccess(), 'NotAttested')
    } finally {
      attestDown = false
    }
    expect(approvals.waiting()).toHaveLength(0)
  })

  test('a host in the RPC envelope never changes the attested origin', async () => {
    const publicHost = 'db-box.tail1234.ts.net'
    const browserNonce = machineKey.nonce()
    attesters.set(`https://${publicHost} ${browserNonce}`, USER_ID)
    const client = machineClient({
      headers: Effect.succeed({ host: publicHost, origin: WEB_URL }),
    })
    const [pairing] = await Promise.all([
      Effect.runPromise(
        client
          .PairBrowser({
            browserNonce,
            label: 'Test browser',
            nonce: machineKey.nonce(),
            userId: USER_ID,
          })
          .pipe(RpcClient.withHeaders({ host: '127.0.0.1' }))
      ),
      answer(true),
    ])
    expect(pairing.info).toMatchObject({ name: 'test-box' })
  })

  test('hello proves the machine holds the browser key', async () => {
    const nonce = machineKey.nonce()
    const info = await createClient(null).GreetMachine({
      browserId: paired.browserId,
      nonce,
    })
    expect(info.proof).toBe(
      machineKey.proof(machineKey.hash(paired.secret), nonce)
    )
    const stranger = await createClient(null).GreetMachine({
      browserId: 'unknown',
      nonce,
    })
    expect(stranger.proof).toBeNull()
  })

  test('a call without a paired secret is refused', async () => {
    await expectError(
      createClient('not-a-secret').ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: 'select 1',
      }),
      'Unauthorized'
    )
  })

  test('unpairing from another process reaches the running machine', async () => {
    const { browserId, secret } = await pair()
    configFiles.remove(path.join(configFiles.browsers, `${browserId}.json`))
    await expectError(createClient(secret).UnpairBrowser(), 'Unauthorized')
    const saved = path.join(home, 'browsers-before-reset')
    fs.cpSync(configFiles.browsers, saved, { recursive: true })
    pairings.reset()
    try {
      await expectError(
        createClient(paired.secret).UnpairBrowser(),
        'Unauthorized'
      )
    } finally {
      fs.cpSync(saved, configFiles.browsers, { recursive: true })
    }
  })

  test('an unpaired browser is refused from then on', async () => {
    const { secret } = await pair()
    await createClient(secret).UnpairBrowser()
    await expectError(
      createClient(secret).SaveSecrets({
        connectionId: ids.full,
        connectionString: sqliteString,
      }),
      'Unauthorized'
    )
  })
})

describe('connections', () => {
  test('a synced SQLite file runs only once its path is saved on the machine', async () => {
    const client = createClient(paired.secret)
    const run = () =>
      client.ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: 'select 1 as one',
      })
    await expectError(run(), 'Unconfirmed')
    await client.SaveSecrets({
      connectionId: ids.full,
      connectionString: `sqlite://${path.join(home, 'other.db')}`,
    })
    await expectError(run(), 'Unconfirmed')
    await client.SaveSecrets({
      connectionId: ids.full,
      connectionString: sqliteString,
    })
    const { result } = await run()
    expect(JSON.stringify(result)).toContain('one')
  })

  test('a synced certificate file or machine login is refused until saved on the machine', async () => {
    const client = createClient(paired.secret)
    await expectError(
      client.ExecuteQuery({
        dialect: Dialect.Postgres,
        connectionId: ids.certificate,
        query: 'select 1',
      }),
      'Unconfirmed'
    )
    await expectError(
      client.ExecuteQuery({
        dialect: Dialect.MongoDB,
        connectionId: ids.machineLogin,
        query: 'db.users.find()',
      }),
      'Unconfirmed'
    )
    await client.SaveSecrets({
      connectionId: ids.machineLogin,
      connectionString:
        'mongodb://elsewhere.example.com/app?authMechanism=MONGODB-AWS',
    })
    await expectError(
      client.ExecuteQuery({
        dialect: Dialect.MongoDB,
        connectionId: ids.machineLogin,
        query: 'db.users.find()',
      }),
      'Unconfirmed'
    )
  })

  test('a machine login routed through a proxy the machine was not allowed is refused', async () => {
    const client = createClient(paired.secret)
    await client.SaveSecrets({
      connectionId: ids.proxied,
      connectionString: machineLoginString,
    })
    await expectError(
      client.ExecuteQuery({
        dialect: Dialect.MongoDB,
        connectionId: ids.proxied,
        query: 'db.users.find()',
      }),
      'Unconfirmed'
    )
  })

  test("a synced SSH tunnel is refused until saved on the machine, since it uses this computer's keys", async () => {
    await expectError(
      createClient(paired.secret).ExecuteQuery({
        dialect: Dialect.Postgres,
        connectionId: ids.tunnel,
        query: 'select 1',
      }),
      'Unconfirmed'
    )
  })

  test.each([
    [
      'signs in another way',
      'postgresql://user:secret@db.internal:5432/app?ssh_host=bastion.example.com&ssh_user=deploy&ssh_auth=password',
    ],
    [
      'reaches another database host',
      'postgresql://user:secret@other.internal:5432/app?ssh_host=bastion.example.com&ssh_user=deploy&ssh_auth=agent',
    ],
  ])(
    'a synced tunnel that %s than the one saved on the machine is refused',
    async (_, saved) => {
      const client = createClient(paired.secret)
      await client.SaveSecrets({
        connectionId: ids.tunnel,
        connectionString: saved,
      })
      await expectError(
        client.ExecuteQuery({
          dialect: Dialect.Postgres,
          connectionId: ids.tunnel,
          query: 'select 1',
        }),
        'Unconfirmed'
      )
    }
  )

  test('a query through an unknown SSH host key fails with the key, and runs once the browser trusts it', async () => {
    const client = createClient(paired.secret)
    const hostKey = {
      fingerprint: 'SHA256:abc',
      host: 'bastion.example.com',
      keyType: 'ssh-ed25519',
    }
    let isTrusted = false
    forwarding.use(
      Effect.fn(function* openTunnel(connectionString) {
        isTrusted ||= yield* hostKeys.confirm(connectionString)(hostKey)
        if (!isTrusted) {
          return yield* tunnelError(HOST_KEY_REFUSALS.unknown)
        }
        return null
      })
    )
    const saved = `${sqliteString}?ssh_host=bastion.example.com&ssh_user=deploy&ssh_auth=agent`
    serverCopies[ids.socketless] = modified(saved)
    await client.SaveSecrets({
      connectionId: ids.socketless,
      connectionString: saved,
    })
    const run = () =>
      client.ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.socketless,
        query: 'select 1 as one',
      })
    await client.TrustHostKey(hostKey)
    const error = await expectError(run(), 'UnknownHostKey')
    expect(error).toMatchObject({ hostKey })
    await client.TrustHostKey(hostKey)
    const { result } = await run()
    expect(JSON.stringify(result)).toContain('one')
  })

  test.each([
    ['a file in an app data folder', `sqlite://${appDataFile}`],
    ['a cloud login to a server other than Atlas', machineLoginString],
  ])('a paired browser cannot have the machine open %s', async (_, saved) => {
    const client = createClient(paired.secret)
    serverCopies[ids.socketless] = modified(saved)
    await client.SaveSecrets({
      connectionId: ids.socketless,
      connectionString: saved,
    })
    const error = await expectError(
      saved.startsWith('sqlite')
        ? client.ExecuteQuery({
            dialect: Dialect.SQLite,
            connectionId: ids.socketless,
            query: 'select 1',
          })
        : client.ExecuteQuery({
            dialect: Dialect.MongoDB,
            connectionId: ids.socketless,
            query: 'db.users.find()',
          }),
      'BadRequest'
    )
    expect(error).toMatchObject({
      message: expect.stringContaining('desktop app'),
    })
  })

  test('secrets are saved only for a connection Tamery confirms', async () => {
    const client = createClient(paired.secret)
    await expectError(
      client.SaveSecrets({
        connectionId: ids.gone,
        connectionString: sqliteString,
      }),
      'NotFound'
    )
    const notV7 = '6f1c2b3a-0000-4000-8000-000000000001'
    const response = await fetch(`${machineUrl}${RPC_PATH}/`, {
      body: `${JSON.stringify({
        _tag: 'Request',
        headers: [],
        id: '1',
        payload: { connectionId: notV7, connectionString: sqliteString },
        tag: 'SaveSecrets',
      })}\n`,
      headers: {
        authorization: `Bearer ${paired.secret}`,
        'content-type': 'application/ndjson',
        origin: WEB_URL,
        [VERSION_HEADER]: RPC_MIN_VERSION,
      },
      method: 'POST',
    })
    expect(await response.text()).toContain(UNEXPECTED_DEFECT)
    expect(await vault.connection(notV7)).toBeNull()
    apiDown = true
    try {
      await expect(
        client.SaveSecrets({
          connectionId: ids.unresolved,
          connectionString: sqliteString,
        })
      ).rejects.toThrow()
    } finally {
      apiDown = false
    }
    expect(await vault.connection(ids.gone)).toBeNull()
    expect(await vault.connection(ids.unresolved)).toBeNull()
  })

  test('a Metadata only connection asks for everything, then runs from the saved copy', async () => {
    const client = createClient(paired.secret)
    const error = await expectError(
      client.ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.metadataOnly,
        query: 'select 1',
      }),
      'NeedsSecrets'
    )
    expect(error).toMatchObject({
      connectionId: ids.metadataOnly,
      fields: 'all',
    })
    await client.SaveSecrets({
      connectionId: ids.metadataOnly,
      connectionString: sqliteString,
    })
    await client.ExecuteQuery({
      dialect: Dialect.SQLite,
      connectionId: ids.metadataOnly,
      query: 'select 1',
    })
  })

  test('a No password connection asks for the password only', async () => {
    const error = await expectError(
      createClient(paired.secret).ExecuteQuery({
        dialect: Dialect.Postgres,
        connectionId: ids.noPassword,
        query: 'select 1',
      }),
      'NeedsSecrets'
    )
    expect(error).toMatchObject({ fields: ['password'] })
  })

  test('saving one missing field keeps the secrets saved before', async () => {
    const client = createClient(paired.secret)
    await client.SaveSecrets({
      connectionId: ids.noPassword,
      connectionString:
        'postgresql://user:secret@db.internal:5432/app?sslpassword=kept',
    })
    await client.SaveSecrets({
      connectionId: ids.noPassword,
      connectionString:
        'postgresql://user:new@db.internal:5432/app?sslpassword=',
    })
    expect(await vault.connection(ids.noPassword)).toContain('sslpassword=kept')
  })

  test('with the API down, a resolved or locally saved connection still runs', async () => {
    apiDown = true
    try {
      const client = createClient(paired.secret)
      await client.ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: 'select 1',
      })
      await client.ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.metadataOnly,
        query: 'select 1',
      })
    } finally {
      apiDown = false
    }
  })

  test('a query cannot reach a SQLite file other than the one allowed', async () => {
    const error = await createClient(paired.secret)
      .ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: `attach database '${path.join(home, 'other.db')}' as other`,
      })
      .catch((error_: unknown) => error_)
    expect(error).toMatchObject({
      message: expect.stringMatching(/not authorized/iu),
    })
    await expect(
      createClient(paired.secret).ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: `vacuum into '${path.join(home, 'copy.db')}'`,
      })
    ).rejects.toThrow()
    expect(fs.existsSync(path.join(home, 'copy.db'))).toBe(false)
  })

  test('VACUUM still runs, since it attaches no file', async () => {
    await createClient(paired.secret).ExecuteQuery({
      dialect: Dialect.SQLite,
      connectionId: ids.full,
      query: 'vacuum',
    })
  })

  test('a connection runs only as its own dialect, so another one cannot open its path as a file', async () => {
    await expect(
      createClient(paired.secret).ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.socketless,
        query: 'select 1',
      })
    ).rejects.toMatchObject({ _tag: 'BadRequest' })
  })

  test('a session Tamery ended stops even a locally saved connection', async () => {
    await vault.setConnection(ids.unresolved, sqliteString)
    signedOut = true
    try {
      await expect(
        createClient(paired.secret).ExecuteQuery({
          dialect: Dialect.SQLite,
          connectionId: ids.unresolved,
          query: 'select 1',
        })
      ).rejects.toThrow()
    } finally {
      signedOut = false
    }
  })

  test('a database error reaches the app with its message', async () => {
    const error = await createClient(paired.secret)
      .ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.full,
        query: 'select from',
      })
      .catch((error_: unknown) => error_)
    expect(error).toMatchObject({
      _tag: 'DriverFailed',
      message: expect.stringContaining('syntax error'),
    })
  })

  test('a connection gone from the account is not found and its saved copy is deleted', async () => {
    await vault.setConnection(ids.gone, sqliteString)
    await expectError(
      createClient(paired.secret).ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionId: ids.gone,
        query: 'select 1',
      }),
      'NotFound'
    )
    expect(await vault.connection(ids.gone)).toBeNull()
  })

  test('a connection string is never run', async () => {
    const error = await createClient(paired.secret)
      .ExecuteQuery({
        dialect: Dialect.SQLite,
        connectionString: sqliteString,
        query: 'select 1',
      } as never)
      .catch((error_: unknown) => error_)
    expect(error).toMatchObject({ _tag: 'BadRequest' })
  })
})

const onFull = (query: string) => ({
  connectionId: ids.full,
  dialect: Dialect.SQLite,
  query,
})

const share = (connectionId: string, shared: boolean) =>
  createClient(paired.secret).ShareConnection({ connectionId, shared })

const tableExists = async (name: string) => {
  const { result } = await createClient(paired.secret).ExecuteQuery({
    ...onFull(
      `select count(*) as found from sqlite_master where name = '${name}'`
    ),
  })
  return JSON.stringify(result).includes('[1]')
}

describe('teammates', () => {
  const TEAMMATE_ID = 'teammate-1'
  const pairTeammate = async () => {
    await share(ids.full, true)
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, 'write')
    return pairLinked(TEAMMATE_ID)
  }

  afterEach(async () => {
    teammateAccess.clear()
    teammateResources.clear()
    pairings.allowTeammate(TEAMMATE_ID)
    await Promise.all(
      [ids.full, ids.unsaved, ids.moved, ids.ownerNeverRan].map((id) =>
        share(id, false)
      )
    )
  })

  const shareWith = async (connectionId: string, access: 'read' | 'write') => {
    await share(connectionId, true)
    teammateAccess.set(`${TEAMMATE_ID} ${connectionId}`, access)
  }

  const openTransaction = async (access: 'read' | 'write') => {
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, access)
    const { secret } = await pairTeammate()
    const client = createLinkedClient(secret)
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, access)
    const { txId } = await client.BeginTransaction({
      connectionId: ids.full,
      dialect: Dialect.SQLite,
    })
    const step = (query: string) =>
      client.ExecuteTransactionQuery({
        dialect: Dialect.SQLite,
        query,
        txId,
        values: [],
      })
    const commit = () =>
      client.CommitTransaction({ dialect: Dialect.SQLite, txId })
    return { client, commit, step, txId }
  }

  test('unsharing or leaving the workspace stops a transaction already open, and rolls it back', async () => {
    const { commit, step } = await openTransaction('write')
    await step('create table kept_open (a)')
    await share(ids.full, false)
    await expectError(step('insert into kept_open values (1)'), 'NotFound')
    await share(ids.full, true)
    await expectError(commit(), 'DriverFailed')
    expect(await tableExists('kept_open')).toBe(false)

    const second = await openTransaction('write')
    await second.step('create table left_open (a)')
    teammateAccess.clear()
    await expectError(second.commit(), 'NotFound')
    expect(await tableExists('left_open')).toBe(false)
  })

  test('a teammate made a viewer mid-transaction writes no more, and its commit rolls back', async () => {
    const { commit, step } = await openTransaction('write')
    await step('create table demoted (a)')
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, 'read')
    await expectError(step('insert into demoted values (1)'), 'BadRequest')
    await expectError(commit(), 'BadRequest')
    expect(await tableExists('demoted')).toBe(false)
  })

  test('a viewer’s commit never commits', async () => {
    const { commit, step } = await openTransaction('read')
    await step('select 1')
    await commit()
    await expectError(step('select 1'), 'DriverFailed')
  })

  test('a viewer cannot run SQL Server through the machine, which opens no read-only transaction', async () => {
    await shareWith(ids.full, 'read')
    const { secret } = await pairLinked(TEAMMATE_ID)
    const failure = await expectError(
      createLinkedClient(secret).ExecuteQuery({
        ...onFull('select 1'),
        dialect: Dialect.MSSQL,
      }),
      'BadRequest'
    )
    expect(failure).toMatchObject({
      message: expect.stringContaining('SQL Server'),
    })
  })

  test('a teammate reaches only the server the owner saved, never one another editor moved it to', async () => {
    const { secret } = await pairTeammate()
    await vault.setConnection(
      ids.moved,
      'postgresql://user:pw@db.internal:5432/app'
    )
    await shareWith(ids.moved, 'write')
    await expectError(
      createLinkedClient(secret).ExecuteQuery({
        connectionId: ids.moved,
        dialect: Dialect.Postgres,
        query: 'select 1',
      }),
      'BadRequest'
    )
    await shareWith(ids.ownerNeverRan, 'write')
    await expectError(
      createLinkedClient(secret).ExecuteQuery({
        connectionId: ids.ownerNeverRan,
        dialect: Dialect.Postgres,
        query: 'select 1',
      }),
      'BadRequest'
    )
  })

  test('a teammate picks only a database the connection lists', async () => {
    const { secret } = await pairTeammate()
    teammateResources.set(ids.full, ['main'])
    await expectError(
      createLinkedClient(secret).ExecuteQuery({
        ...onFull('select 1'),
        resourceName: 'other',
      }),
      'NotFound'
    )
    await createLinkedClient(secret).ExecuteQuery({
      ...onFull('select 1'),
      resourceName: 'main',
    })
  })

  test('a teammate’s name cannot write control characters into the terminal', async () => {
    const sneaky = 'teammate\u001B[2K\rYour MacBook'
    await shareWith(ids.full, 'write')
    teammateAccess.set(`${sneaky} ${ids.full}`, 'write')
    await pairLinked(sneaky)
    const [listed] = pairings
      .teammates()
      .filter(({ id }) => id === sneaky)
      .map(({ label }) => label)
    expect(listed).toContain('teammate[2KYour MacBook')
    expect(listed).not.toContain('\r')
    pairings.removeTeammate({ id: sneaky, label: 'x' })
    pairings.allowTeammate(sneaky)
  })

  test('a teammate Tamery vouches for pairs over the link without a question, only for what the owner shared here', async () => {
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, 'write')
    await expectError(pairLinked(TEAMMATE_ID), 'NotFound')
    await expectError(requestAccess({ userId: TEAMMATE_ID }), 'OtherAccount')
    await pairTeammate()
    expect(approvals.waiting()).toHaveLength(0)
    expect(pairings.teammates()).toContainEqual(
      expect.objectContaining({ id: TEAMMATE_ID })
    )
  })

  test('a relay that swaps the machine key never pairs a teammate, though Tamery vouches for them', async () => {
    await share(ids.full, true)
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, 'write')
    const { client, relayKey } = swappingRelay()
    const before = pairings.teammates().length
    await expectError(pairLinked(TEAMMATE_ID, client, relayKey), 'OtherAccount')
    expect(pairings.teammates()).toHaveLength(before)
  })

  test('a teammate keeps one pairing, whatever number of times they connect', async () => {
    await pairTeammate()
    await pairTeammate()
    expect(
      pairings.teammates().filter(({ id }) => id === TEAMMATE_ID)
    ).toHaveLength(1)
  })

  test('a teammate runs queries only on connections shared with them, and reads only with a read role', async () => {
    const { secret } = await pairTeammate()
    const client = createLinkedClient(secret)
    const { result } = await client.ExecuteQuery(onFull('select 1 as one'))
    expect(JSON.stringify(result)).toContain('one')
    teammateAccess.set(`${TEAMMATE_ID} ${ids.full}`, 'read')
    await expectError(
      client.ExecuteQuery(onFull('create table written (a)')),
      'BadRequest'
    )
    teammateAccess.set(`${TEAMMATE_ID} ${ids.noPassword}`, 'write')
    await expectError(
      client.ExecuteQuery({
        ...onFull('select 1'),
        connectionId: ids.noPassword,
      }),
      'NotFound'
    )
    await share(ids.full, false)
    await expectError(client.ExecuteQuery(onFull('select 1')), 'NotFound')
    await share(ids.full, true)
    teammateAccess.clear()
    await expectError(client.ExecuteQuery(onFull('select 1')), 'NotFound')
  })

  test('a teammate reaches no other call, nor the machine outside the link', async () => {
    const { secret } = await pairTeammate()
    const client = createLinkedClient(secret)
    await expectError(client.FindLocalDatabases(), 'Unauthorized')
    await expectError(client.ListLocalSkills(), 'Unauthorized')
    await expectError(
      client.ShareConnection({ connectionId: ids.unsaved, shared: true }),
      'Unauthorized'
    )
    await expectError(
      client.SaveSecrets({
        connectionId: ids.full,
        connectionString: sqliteString,
      }),
      'Unauthorized'
    )
    await expectError(
      createClient(secret).ExecuteQuery(onFull('select 1')),
      'Unauthorized'
    )
    await expect(
      createLegacyClient(secret).localSkills.list()
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  test('a teammate never answers what only the owner can', async () => {
    const { secret } = await pairTeammate()
    await share(ids.unsaved, true)
    teammateAccess.set(`${TEAMMATE_ID} ${ids.unsaved}`, 'write')
    await expectError(
      createLinkedClient(secret).ExecuteQuery({
        ...onFull('select 1'),
        connectionId: ids.unsaved,
      }),
      'BadRequest'
    )
  })

  test('a teammate removed on the machine stays out, though Tamery still vouches for them, until let back', async () => {
    const pairing = await pairTeammate()
    pairings.removeTeammate({ id: TEAMMATE_ID, label: 'Teammate' })
    await expectError(
      createLinkedClient(pairing.secret).ExecuteQuery(onFull('select 1')),
      'Unauthorized'
    )
    await expectError(pairLinked(TEAMMATE_ID), 'NotFound')
    pairings.allowTeammate(TEAMMATE_ID)
    await pairLinked(TEAMMATE_ID)
  })
})

describe('local databases', () => {
  test('an unpaired browser finds and keeps nothing', async () => {
    const client = createClient(null)
    await expectError(client.FindLocalDatabases(), 'Unauthorized')
    await expectError(
      client.KeepFoundPassword({
        connectionId: ids.found,
        connectionString: FOUND.connectionString,
        found: FOUND.connectionString,
      }),
      'Unauthorized'
    )
  })

  test('a found password stays on the machine and fills in only the server it was found on', async () => {
    const client = createClient(paired.secret)
    let resolved = ''
    forwarding.use((connectionString) => {
      resolved = connectionString
      return Effect.fail(new Error('stopped before connecting'))
    })
    const runOn = (connectionId: string) =>
      client.ExecuteQuery({
        dialect: Dialect.Postgres,
        connectionId,
        query: 'select 1',
      })
    expect(await client.FindLocalDatabases()).toEqual([
      FOUND,
      FOUND_WITHOUT_PASSWORD,
      { ...FOUND_REMOTE, hasPassword: false },
    ])
    for (const refused of [
      FOUND_WITHOUT_PASSWORD.connectionString,
      'postgresql://admin@evil.example/app',
      FOUND_REMOTE.connectionString,
    ].map((found) => ({ connectionString: found, found }))) {
      expect(
        // oxlint-disable-next-line eslint/no-await-in-loop -- each keep must finish before the next
        await client.KeepFoundPassword({
          connectionId: ids.found,
          ...refused,
        })
      ).toBe(false)
    }
    expect(
      await client.KeepFoundPassword({
        connectionId: ids.found,
        connectionString: 'postgresql://me@evil.example:5433/orders',
        found: FOUND.connectionString,
      })
    ).toBe(false)
    for (const connectionId of [ids.found, ids.foundElsewhere]) {
      expect(
        // oxlint-disable-next-line eslint/no-await-in-loop -- each keep must finish before the next
        await client.KeepFoundPassword({
          connectionId,
          connectionString: 'postgresql://me@localhost:5433/orders',
          found: FOUND.connectionString,
        })
      ).toBe(true)
    }
    expect(approvals.waiting()).toHaveLength(0)
    await runOn(ids.found).catch(() => null)
    expect(new SafeURL(resolved).password).toBe(
      encodeURIComponent(FOUND_PASSWORD)
    )
    await expectError(runOn(ids.foundElsewhere), 'NeedsSecrets')
  })
})

describe('vault', () => {
  test('a vault another process rewrote is read, never overwritten with an older copy', async () => {
    const account = { email: 'other@tamery.test', id: 'user-2', token: 't' }
    configFiles.write(
      configFiles.vault,
      encrypt({
        secret: 'test-key',
        text: JSON.stringify({ account, connections: {} }),
      })
    )
    await vault.setConnection(ids.full, sqliteString)
    expect(await vault.account()).toEqual(account)
  })

  test('a new vault over SSH keeps its key in a file, never asking the keychain', async () => {
    configFiles.remove(configFiles.vault)
    configFiles.remove(configFiles.key)
    process.env.SSH_CONNECTION = '10.0.0.2 51000 10.0.0.1 22'
    const keychain = [
      spyOn(Bun.secrets, 'get').mockRejectedValue(new Error('asked')),
      spyOn(Bun.secrets, 'set').mockRejectedValue(new Error('asked')),
    ]
    try {
      await vault.setConnection(ids.full, sqliteString)
      expect(fs.existsSync(configFiles.key)).toBe(true)
      expect(await vault.connection(ids.full)).toBe(sqliteString)
      for (const spy of keychain) {
        expect(spy).not.toHaveBeenCalled()
      }
    } finally {
      delete process.env.SSH_CONNECTION
      for (const spy of keychain) {
        spy.mockRestore()
      }
      configFiles.remove(configFiles.vault)
      fs.writeFileSync(configFiles.key, 'test-key')
    }
  })

  test('a vault the machine cannot read reaches the browser as its own error', async () => {
    configFiles.write(configFiles.vault, 'not a vault')
    try {
      await expectError(
        createClient(paired.secret).SaveSecrets({
          connectionId: ids.full,
          connectionString: sqliteString,
        }),
        'VaultUnreadable'
      )
    } finally {
      configFiles.remove(configFiles.vault)
    }
  })

  test('logout resets a vault it cannot read', async () => {
    configFiles.write(configFiles.vault, 'not a vault')
    const keychain = spyOn(Bun.secrets, 'delete').mockResolvedValue(true)
    try {
      await expect(vault.account()).rejects.toThrow()
      await logout()
      expect(fs.existsSync(configFiles.vault)).toBe(false)
      expect(pairings.labels()).toHaveLength(0)
    } finally {
      keychain.mockRestore()
      fs.writeFileSync(configFiles.key, 'test-key')
    }
  })

  describe('a running machine', () => {
    const account = { email: 'me@tamery.test', id: USER_ID, token: 't' }
    const setAccount = (saved: typeof account | null) =>
      runtime.runPromise(Effect.andThen(Vault, (it) => it.setAccount(saved)))
    const watch = () => runtime.runPromise(untilSignedOut(account, '5 millis'))

    test('stops once its account signs out on this computer', async () => {
      await setAccount(account)
      const keychain = spyOn(Bun.secrets, 'delete').mockResolvedValue(true)
      try {
        const done = watch()
        await logout()
        await done
      } finally {
        keychain.mockRestore()
        fs.writeFileSync(configFiles.key, 'test-key')
      }
    })

    test.each([
      ['account', { ...account, id: 'user-2' }],
      ['session', { ...account, token: 'other' }],
    ])('stops once another %s signs in', async (_, other) => {
      await setAccount(account)
      const done = watch()
      await setAccount(other)
      await done
      configFiles.remove(configFiles.vault)
    })

    test('keeps running while the vault cannot be read', async () => {
      await setAccount(account)
      const done = watch()
      configFiles.write(configFiles.vault, 'not a vault')
      const first = await Promise.race([
        done.then(() => 'stopped'),
        Bun.sleep(50).then(() => 'running'),
      ])
      expect(first).toBe('running')
      configFiles.remove(configFiles.vault)
      await done
    })
  })
})

const startLinkWith = (respond: (request: Request) => Promise<Response>) =>
  Effect.gen(function* startLink() {
    const linkCommands = yield* Queue.unbounded<
      typeof LinkCommand.Type,
      Cause.Done
    >()
    const pushes = yield* Queue.unbounded<{
      frames: readonly (typeof LinkFrame.Type)[]
      linkId: string
      refused: string | null
      relayId: string
    }>()
    const pushed: string[] = []
    const linkApi = {
      rpc: {
        LinkMachine: () => Stream.fromQueue(linkCommands),
        PushMachineRelay: (push: {
          frames: readonly (typeof LinkFrame.Type)[]
          linkId: string
          refused: string | null
          relayId: string
        }) => {
          pushed.push(push.relayId)
          return Queue.offer(pushes, push)
        },
      },
    }
    yield* Queue.offer(linkCommands, { kind: 'linked', linkId: LINK_ID })
    const link = yield* Effect.forkScoped(
      holdLink({
        answer: respond,
        id: MACHINE_ID,
        keys: {
          publicKey: LINK_KEY,
          secretKey: machineLink.encodeKey(linkKeys.secretKey),
        },
      }).pipe(Effect.provide(Layer.succeed(Api, linkApi as never)))
    )
    const relay = (request: typeof LinkRequest.Type) =>
      Stream.unwrap(
        Effect.gen(function* relayed() {
          yield* Queue.offer(linkCommands, { kind: 'request', request })
          return Stream.fromQueue(pushes).pipe(
            Stream.filter(
              (push) =>
                push.relayId === request.relayId && push.linkId === LINK_ID
            ),
            Stream.flatMap((push) =>
              push.refused
                ? Stream.fail(new Error(`refused: ${push.refused}`))
                : Stream.fromIterable(push.frames)
            )
          )
        })
      )
    return { linkCommands, link, pushed, pushes, relay }
  })

const LINK_ID = '0190a1b2-0000-7000-8000-0000000000aa'

const fetchThroughLink = (
  relay: (
    request: typeof LinkRequest.Type
  ) => Stream.Stream<typeof LinkFrame.Type, unknown>
) => makeLinkFetch({ machineId: MACHINE_ID, machineKey: LINK_KEY, relay })

const agentClient = (secret: string | null) =>
  machineClient({
    headers: Effect.succeed({
      ...(secret && { authorization: `Bearer ${secret}` }),
      origin: WEB_URL,
    }),
  })

const overLink = <A, E>(call: Effect.Effect<A, E>) =>
  Effect.runPromise(
    Effect.provideService(
      call,
      FetchHttpClient.Fetch,
      linkFetch(LINK_KEY, answerMachine())
    )
  )

describe('agents', () => {
  const prompt = {
    agentId: 'claude',
    chatId: '0190a1b2-0000-7000-8000-0000000000a1',
    fresh: false,
    history: null,
    text: 'What changed in orders today?',
  }
  let agent: Awaited<ReturnType<typeof pair>>
  beforeAll(async () => {
    agent = await pair()
    await overLink(agentClient(agent.secret).AllowMachineAgents())
  })

  test('an unpaired browser neither lists nor runs agents', async () => {
    await expectError(createClient(null).ListMachineAgents(), 'Unauthorized')
    const ran = await Effect.runPromise(
      agentClient(null)
        .RunMachineAgent(prompt)
        .pipe(Stream.runCollect, Effect.flip)
    )
    expect(ran).toMatchObject({ _tag: 'Unauthorized' })
    expect(agentRuns).toHaveLength(0)
  })

  test('over the link a turn runs sealed: the relay never reads the prompt or the answer', async () => {
    const carried: string[] = []
    const answerer = answerMachine()
    const relay: typeof answerer = (request) => {
      carried.push(JSON.stringify(request))
      return answerer(request).pipe(
        Stream.tap((frame) =>
          Effect.sync(() => carried.push(JSON.stringify(frame)))
        )
      )
    }
    const items = await Effect.runPromise(
      agentClient(agent.secret)
        .RunMachineAgent(prompt)
        .pipe(
          Stream.runCollect,
          Effect.provideService(
            FetchHttpClient.Fetch,
            linkFetch(LINK_KEY, relay)
          )
        )
    )
    expect(items.map(({ kind }) => kind)).toEqual(['event', 'answer'])
    expect(agentRuns.at(-1)).toEqual({ from: 'Test browser', prompt })
    expect(carried.length).toBeGreaterThan(0)
    expect(carried.join('\n')).not.toContain('orders today')
    expect(carried.join('\n')).not.toContain('agent_message_chunk')
  })

  test('a pairing this computer never let use its agents is refused until it does, and can give them up', async () => {
    const runs = agentRuns.length
    const secret = crypto.randomUUID()
    configFiles.write(
      path.join(configFiles.browsers, `${crypto.randomUUID()}.json`),
      JSON.stringify({ hash: machineKey.hash(secret), label: 'Old browser' })
    )
    const client = agentClient(secret)
    const refused = async () => {
      expect(
        await overLink(Effect.flip(client.ListMachineAgents()))
      ).toBeInstanceOf(AgentsNotAllowed)
      expect(
        await overLink(
          client.RunMachineAgent(prompt).pipe(Stream.runCollect, Effect.flip)
        )
      ).toBeInstanceOf(AgentsNotAllowed)
    }

    await refused()
    agentsHost.allows = false
    expect(await overLink(client.AllowMachineAgents())).toBe(false)
    await refused()
    agentsHost.allows = true
    expect(await overLink(client.AllowMachineAgents())).toBe(true)
    expect(await overLink(client.ListMachineAgents())).toEqual([
      'claude',
      HANGING_AGENT,
    ])
    await overLink(client.ForgetMachineAgents())
    await refused()
    expect(agentRuns).toHaveLength(runs)
  })

  test('a new pairing gets agents only when allowed apart from its queries', async () => {
    const queriesOnly = await pair()
    expect(
      await overLink(
        Effect.flip(agentClient(queriesOnly.secret).ListMachineAgents())
      )
    ).toBeInstanceOf(AgentsNotAllowed)
  })

  test('at its address the machine runs no agents, even for a paired browser', async () => {
    const runs = agentRuns.length
    expect(await createClient(agent.secret).ListMachineAgents()).toBeNull()
    const ran = await Effect.runPromise(
      agentClient(agent.secret)
        .RunMachineAgent(prompt)
        .pipe(Stream.runCollect, Effect.flip)
    )
    expect(ran).toBeInstanceOf(AgentsOff)
    expect(agentRuns).toHaveLength(runs)
    expect(
      await Effect.runPromise(
        Effect.flip(agentClient(agent.secret).AllowMachineAgents())
      )
    ).toBeInstanceOf(AgentsOff)
    expect(
      await overLink(agentClient(agent.secret).ListMachineAgents())
    ).toEqual(['claude', HANGING_AGENT])
  })

  test('a computer that turned agents off lists none and refuses a turn', async () => {
    agentsHost.on = false
    try {
      expect(
        await overLink(agentClient(agent.secret).ListMachineAgents())
      ).toBeNull()
      const ran = await overLink(
        agentClient(agent.secret)
          .RunMachineAgent(prompt)
          .pipe(Stream.runCollect, Effect.flip)
      )
      expect(ran).toBeInstanceOf(AgentsOff)
    } finally {
      agentsHost.on = true
    }
  })

  test('a browser leaving the turn stops the agent on the computer', async () => {
    const before = agentsHost.stopped
    await Effect.runPromise(
      agentClient(agent.secret)
        .RunMachineAgent({ ...prompt, agentId: HANGING_AGENT })
        .pipe(
          Stream.take(1),
          Stream.runDrain,
          Effect.provideService(
            FetchHttpClient.Fetch,
            linkFetch(LINK_KEY, answerMachine())
          )
        )
    )
    for (
      let tries = 0;
      agentsHost.stopped === before && tries < 100;
      tries += 1
    ) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for the machine to stop the turn
      await Bun.sleep(10)
    }
    expect(agentsHost.stopped).toBe(before + 1)
  })
})

describe('link', () => {
  test('a command from a later API is skipped, and its request refused as another version', async () => {
    const push = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* later() {
          const { linkCommands, pushes } = yield* startLinkWith(() =>
            Promise.resolve(new Response('never'))
          )
          yield* Queue.offer(linkCommands, { kind: 'later' })
          yield* Queue.offer(linkCommands, {
            kind: 'request',
            request: {
              kind: 'later',
              relayId: '0190a1b2-0000-7000-8000-0000000000cc',
            },
          })
          return yield* Queue.take(pushes)
        })
      )
    )
    expect(push).toMatchObject({
      frames: [],
      linkId: LINK_ID,
      refused: 'version',
      relayId: '0190a1b2-0000-7000-8000-0000000000cc',
    })
  })

  test('a linked machine answers a sealed request and pushes its answer with the link id', async () => {
    const text = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* answered() {
          const { relay } = yield* startLinkWith(
            async (request) => new Response(`hello ${await request.text()}`)
          )
          const fetchLink = yield* fetchThroughLink(relay)
          const response = yield* Effect.promise(() =>
            fetchLink('tamery-link://machine/rpc', {
              body: 'there',
              method: 'POST',
            })
          )
          return yield* Effect.promise(() => response.text())
        })
      )
    )
    expect(text).toBe('hello there')
  })

  test('a streamed answer goes out in a few pushes, so a long turn stays under the push limit', async () => {
    const parts = 40
    const { pushed, text } = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* streamed() {
          const link = yield* startLinkWith(() =>
            Promise.resolve(
              new Response(
                Stream.toReadableStream(
                  Stream.range(1, parts).pipe(
                    Stream.tap(() => Effect.sleep('5 millis')),
                    Stream.map((part) => new TextEncoder().encode(`${part};`))
                  )
                )
              )
            )
          )
          const fetchLink = yield* fetchThroughLink(link.relay)
          const response = yield* Effect.promise(() =>
            fetchLink('tamery-link://machine/rpc', { method: 'POST' })
          )
          return {
            pushed: link.pushed,
            text: yield* Effect.promise(() => response.text()),
          }
        })
      )
    )
    expect(text.split(';')).toHaveLength(parts + 1)
    expect(pushed.length).toBeLessThanOrEqual(3)
  })

  test('a request the machine cannot open is refused with its reason', async () => {
    const push = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* refused() {
          const { linkCommands, pushes } = yield* startLinkWith(() =>
            Promise.resolve(new Response('never'))
          )
          yield* Queue.offer(linkCommands, {
            kind: 'request',
            request: {
              kind: 'call',
              relayId: '0190a1b2-0000-7000-8000-0000000000bb',
              sealed: 'AAAA',
              session: LINK_KEY,
              v: 1,
            },
          })
          return yield* Queue.take(pushes)
        })
      )
    )
    expect(push).toMatchObject({
      frames: [],
      linkId: LINK_ID,
      refused: 'session',
    })
  })

  test('a cancel stops the request on the machine, and a repeated relay id never restarts it', async () => {
    const aborted = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* cancelled() {
          const signalled = yield* Deferred.make<true>()
          let started = 0
          const sent = yield* Deferred.make<typeof LinkRequest.Type>()
          const { linkCommands, relay } = yield* startLinkWith((request) => {
            started += 1
            request.signal.addEventListener('abort', () =>
              Deferred.doneUnsafe(signalled, Exit.succeed(true))
            )
            return Effect.runPromise(Effect.never)
          })
          const fetchLink = yield* fetchThroughLink((request) =>
            request.kind === 'call'
              ? Stream.unwrap(
                  Effect.as(
                    Effect.andThen(
                      Queue.offer(linkCommands, { kind: 'request', request }),
                      Deferred.succeed(sent, request)
                    ),
                    Stream.never
                  )
                )
              : relay(request)
          )
          yield* Effect.forkScoped(
            Effect.promise(() =>
              fetchLink('tamery-link://machine/rpc', { method: 'POST' })
            )
          )
          const request = yield* Deferred.await(sent)
          yield* Effect.sleep('20 millis')
          yield* Queue.offer(linkCommands, { kind: 'request', request })
          yield* Effect.sleep('20 millis')
          expect(started).toBe(1)
          yield* Queue.offer(linkCommands, {
            kind: 'cancel',
            relayId: request.relayId,
          })
          return yield* Deferred.await(signalled)
        })
      )
    )
    expect(aborted).toBe(true)
  })

  test('a link that ends stops the requests it carried', async () => {
    const aborted = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* ended() {
          const signalled = yield* Deferred.make<true>()
          const sent = yield* Deferred.make<true>()
          const { linkCommands, relay } = yield* startLinkWith((request) => {
            request.signal.addEventListener('abort', () =>
              Deferred.doneUnsafe(signalled, Exit.succeed(true))
            )
            return Effect.runPromise(Effect.never)
          })
          const fetchLink = yield* fetchThroughLink((request) =>
            request.kind === 'call'
              ? Stream.unwrap(
                  Effect.as(
                    Effect.andThen(
                      Queue.offer(linkCommands, { kind: 'request', request }),
                      Deferred.succeed(sent, true)
                    ),
                    Stream.never
                  )
                )
              : relay(request)
          )
          yield* Effect.forkScoped(
            Effect.promise(() =>
              fetchLink('tamery-link://machine/rpc', { method: 'POST' })
            )
          )
          yield* Deferred.await(sent)
          yield* Effect.sleep('20 millis')
          yield* Queue.end(linkCommands)
          return yield* Deferred.await(signalled)
        })
      )
    )
    expect(aborted).toBe(true)
  })
})

const linkKey = () =>
  runtime.runPromise(Effect.andThen(Vault, (it) => it.linkKey))

describe('link key', () => {
  test('is made once, kept encrypted in its own file, and replaced after logout', async () => {
    await runtime.runPromise(
      Effect.andThen(Vault, (it) =>
        it.setAccount({ email: 'me@tamery.test', id: USER_ID, token: 't' })
      )
    )
    const first = await linkKey()
    await runtime.runPromise(
      Effect.andThen(Vault, (it) => it.setConnection(ids.full, sqliteString))
    )
    expect(await linkKey()).toEqual(first)
    expect(fs.readFileSync(configFiles.linkKey, 'utf-8')).not.toContain(
      first.secretKey
    )
    const keychain = spyOn(Bun.secrets, 'delete').mockResolvedValue(true)
    try {
      await logout()
    } finally {
      keychain.mockRestore()
      fs.writeFileSync(configFiles.key, 'test-key')
    }
    await runtime.runPromise(
      Effect.andThen(Vault, (it) =>
        it.setAccount({ email: 'me@tamery.test', id: USER_ID, token: 't' })
      )
    )
    const replaced = await linkKey()
    expect(replaced.publicKey).not.toBe(first.publicKey)
    configFiles.remove(configFiles.vault)
  })

  test('the first process to make it wins, and another one starting at once keeps that key', async () => {
    const first = await linkKey()
    let raced = false
    const exists = spyOn(fs, 'existsSync').mockImplementation((file) => {
      if (file === configFiles.linkKey && !raced) {
        raced = true
        return false
      }
      return fs.statSync(file, { throwIfNoEntry: false }) !== undefined
    })
    try {
      expect(await linkKey()).toEqual(first)
    } finally {
      exists.mockRestore()
    }
  })
})
