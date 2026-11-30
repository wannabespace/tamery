import { describe, expect, it } from 'bun:test'

import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { ConnectionType, Dialect } from '@tamery/shared/enums/connection-type'
import { DatabaseError } from 'pg'

import type { ConnectionParts } from './connection-parts'
import { connectionParts } from './connection-parts'
import {
  adviseRetry,
  diagnoseConnectionError,
  OFFLINE_DIAGNOSIS,
} from './diagnose'
import { PRIVATE_HOST_MESSAGE } from './diagnose-network'
import { toDriverError } from './errors/to-driver-error'
import {
  EMPTY_SSH_TUNNEL,
  SSH_AUTH_ERRORS,
  SSH_HOST_TIMEOUT,
  SSH_TUNNEL_ERROR,
  tunnelError,
} from './ssh/params'

const parts = connectionParts.parse('postgres://me:pw@db.acme.io')

const diagnose = (message: string, overrides: Partial<ConnectionParts> = {}) =>
  diagnoseConnectionError({
    desktop: true,
    message,
    online: true,
    parts: { ...parts, ...overrides },
  })

const diagnoseOffline = (
  message: string,
  overrides: Partial<ConnectionParts> = {}
) =>
  diagnoseConnectionError({
    desktop: true,
    message,
    online: false,
    parts: { ...parts, ...overrides },
  })?.title

describe('diagnoseConnectionError', () => {
  it.each([
    'SSH authentication failed. Check the SSH user and credentials.',
    "Can't reach the SSH host: ENOTFOUND",
    'Timed out reaching the SSH host',
  ])('blames the tunnel, not the database, for %s', (message) => {
    expect(
      diagnose(`${SSH_TUNNEL_ERROR}${message}`, { password: '' })
    ).toStrictEqual({
      hint: message,
      title: "Couldn't open the SSH tunnel",
    })
  })

  it.each([
    [SSH_AUTH_ERRORS.noKeyFile, 'ssh.keyPath'],
    [SSH_AUTH_ERRORS.passphraseNeeded, 'ssh.passphrase'],
    [SSH_AUTH_ERRORS.notAKey, 'ssh.privateKey'],
    [SSH_AUTH_ERRORS.keyFileNotAKey, 'ssh.keyPath'],
    [SSH_AUTH_ERRORS.passwordMissing, 'ssh.password'],
  ] as const)('sends %s to the field at fault', (message, field) => {
    expect(diagnose(`${SSH_TUNNEL_ERROR}${message}`)?.focus).toBe(field)
  })

  it('blames the SSH host when it cannot look up the database host', () => {
    expect(
      diagnose('(SSH) Channel open failure: Name does not resolve', {
        host: 'db.railway.internal',
        ssh: EMPTY_SSH_TUNNEL,
      })?.title
    ).toBe('The SSH host can\'t find "db.railway.internal"')
  })

  it.each([
    '(SSH) Channel open failure: open failed',
    '(SSH) Channel open failure: administratively prohibited',
  ])('blames the SSH host for forbidding the forward in %s', (message) => {
    expect(diagnose(message, { password: '' })).toStrictEqual({
      hint: 'Its sshd forbids forwarding to the database (AllowTcpForwarding or PermitOpen). Ask its admin to allow it for your SSH user.',
      title: "The SSH host doesn't allow port forwarding",
    })
  })

  it('reads a channel the bastion could not open as a database error', () => {
    expect(
      diagnose('(SSH) Channel open failure: Connection refused')?.title
    ).toBe('Connection refused')
  })

  it('points a Docker service name at localhost', () => {
    expect(
      diagnose('getaddrinfo ENOTFOUND postgres', { host: 'postgres' })?.fix
    ).toStrictEqual({
      label: 'Use localhost',
      patch: { host: 'localhost' },
    })
  })

  it('asks for the empty password a remote server will want next', () => {
    expect(
      diagnose('connect EHOSTUNREACH 2a05::1:5432', { password: '' })?.focus
    ).toBe('password')
    expect(
      diagnose('connect ECONNREFUSED 127.0.0.1:5432', {
        host: 'localhost',
        password: '',
      })?.focus
    ).toBeUndefined()
  })

  it('offers a tunnel for a private host that times out', () => {
    expect(
      diagnose('connect ETIMEDOUT 10.0.3.4:5432', { host: '10.0.3.4' })?.fix
        ?.patch
    ).toStrictEqual({
      sshEnabled: true,
    })
  })

  it("turns on SSL in the engine's own option, keeping the others", () => {
    expect(
      diagnose(
        'no pg_hba.conf entry for host "1.2.3.4", user "me", database "app", no encryption',
        {
          options: 'application_name=tamery',
        }
      )?.fix?.patch
    ).toStrictEqual({ options: 'application_name=tamery&sslmode=require' })
  })

  it.each([
    [
      ConnectionType.Postgres,
      'sslmode=require&SSLRootCert=/ca.pem&sslkey=/k.pem&connect_timeout=5',
      'connect_timeout=5&sslmode=disable',
    ],
    [
      ConnectionType.MySQL,
      'ssl=true&sslca=/ca.pem&sslrejectunauthorized=true',
      'ssl=false',
    ],
    [ConnectionType.Oracle, 'ssl=true', 'ssl=false'],
    [
      ConnectionType.MongoDB,
      'tls=true&tlsCAFile=/ca.pem&replicaSet=rs0',
      'replicaSet=rs0&tls=false',
    ],
  ])(
    'turns off SSL on %s without the TLS options the driver refuses beside it',
    (type, options, fixed) => {
      expect(
        diagnose('The server does not support SSL connections', {
          options,
          type,
        })?.fix?.patch
      ).toStrictEqual({ options: fixed })
    }
  )

  it('skips the SQL Server certificate check under the key the driver reads', () => {
    expect(
      diagnose('self-signed certificate in certificate chain', {
        options: 'encrypt=true&TrustServerCertificate=false',
        type: ConnectionType.MSSQL,
      })?.fix?.patch
    ).toStrictEqual({ options: 'encrypt=true&trustservercertificate=true' })
  })

  it('signs a MongoDB user in through admin when the string names no authSource', () => {
    expect(
      diagnose('Authentication failed.', {
        options: 'retryWrites=true',
        type: ConnectionType.MongoDB,
      })?.fix?.patch
    ).toStrictEqual({ options: 'retryWrites=true&authSource=admin' })
  })

  it('switches the engine when the port belongs to another one', () => {
    expect(
      diagnose('connect ECONNREFUSED 1.2.3.4:3306', { port: '3306' })?.fix
        ?.patch
    ).toStrictEqual({
      type: ConnectionType.MySQL,
    })
  })

  it("names the missing database and falls back to the server's default", () => {
    const diagnosis = diagnose('database "shop" does not exist', {
      database: 'shop',
    })
    expect(diagnosis?.title).toBe('Database "shop" doesn\'t exist')
    expect(diagnosis?.fix?.patch).toStrictEqual({ database: 'postgres' })
    expect(
      diagnose("Unknown database 'shop'", {
        database: 'shop',
        type: ConnectionType.MySQL,
      })?.fix?.patch
    ).toStrictEqual({ database: '' })
  })

  it('offers no default database when the default is the one missing', () => {
    expect(
      diagnose('database "postgres" does not exist', { database: 'postgres' })
        ?.fix
    ).toBeUndefined()
  })

  it('asks for the project ref in a Supabase pooler user', () => {
    expect(
      diagnose('password authentication failed for user "postgres"', {
        host: 'aws-0-eu-central-1.pooler.supabase.com',
        user: 'postgres',
      })?.focus
    ).toBe('user')
  })

  it("asks for the password node-postgres won't send empty", () => {
    expect(
      diagnose(
        'SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string',
        { password: '' }
      )
    ).toMatchObject({
      focus: 'password',
      title: 'This server needs a password',
    })
  })

  it.each([
    [
      "Access denied for user 'me'@'%' to database 'app'",
      "This user can't open that database",
    ],
    [
      'Cannot open database "app" requested by the login. The login failed. Login failed for user \'me\'.',
      'Database "app" doesn\'t exist',
    ],
    ['role "me" does not exist', 'User "me" doesn\'t exist'],
    [
      "Host '203.0.113.7' is not allowed to connect to this MySQL server",
      "This user can't connect from your address",
    ],
    ['Tenant or user not found', "Supabase can't find this project"],
    [
      'ORA-01017: invalid credential or not authorized; logon denied',
      'Wrong user or password',
    ],
    [
      'no pg_hba.conf entry for host "203.0.113.7", user "me", database "app", SSL encryption',
      "The server doesn't accept connections from here",
    ],
    [
      "Authentication plugin 'caching_sha2_password' reported error: Authentication requires secure connection.",
      'This sign-in needs SSL',
    ],
    ['the database system is starting up', "The database isn't ready"],
    ['Connection terminated unexpectedly', 'The server closed the connection'],
    ['sorry, too many clients already', 'The server is out of connections'],
    [
      'Failed to connect to db.acme.io:1433 - Could not connect (sequence)',
      'Connection refused',
    ],
    ['ORA-28001: the password has expired', 'The password has expired'],
    [
      "Access denied for user 'me'@'%'. Account is locked.",
      'This account is locked',
    ],
  ])('names %p', (message, title) => {
    expect(diagnose(message)?.title).toBe(title)
  })

  it('sends an Oracle service the listener lacks to the service field', () => {
    expect(
      diagnose(
        'NJS-518: cannot connect to Oracle Database. Service "NOPE" is not registered with the listener at host 127.0.0.1 port 1521.',
        { database: 'NOPE', type: ConnectionType.Oracle }
      )
    ).toMatchObject({
      focus: 'database',
      title: 'Service "NOPE" isn\'t on this server',
    })
  })

  it('names the Oracle listener when it refuses the connection', () => {
    expect(
      diagnose('ORA-12541: TNS:no listener', { type: ConnectionType.Oracle })
        ?.title
    ).toBe("Oracle's listener isn't answering")
  })

  it("blames Azure SQL's firewall when the server refuses the IP", () => {
    expect(
      diagnose(
        "Cannot open server 'acme' requested by the login. Client with IP address '203.0.113.7' is not allowed to access the server.",
        { type: ConnectionType.MSSQL }
      )?.title
    ).toBe("Azure SQL won't accept connections from here")
  })

  it('reads a missing SQLite file without asking for a password', () => {
    expect(
      diagnose('Unable to open database file', {
        database: '/srv/app.db',
        host: '',
        password: '',
        type: ConnectionType.SQLite,
      })?.title
    ).toBe("Can't open the database file")
  })

  it('offers http:// when a ClickHouse port answers without TLS', () => {
    expect(
      diagnose(
        'write EPROTO 1254133270560:error:100000f7:SSL routines:OPENSSL_internal:WRONG_VERSION_NUMBER',
        connectionParts.parse('https://default:pw@ch.acme.io:8124')
      )?.fix
    ).toStrictEqual({ label: 'Use http://', patch: { https: false } })
  })

  it('names an ended MotherDuck trial', () => {
    expect(
      diagnose(
        "Could not connect to database: Invalid Input Error: Invalid Error: Your MotherDuck trial has ended. For more info, please open: https://app.motherduck.com. An organization admin must select from Free, Lite, or Business plans to restore access. (request id: '81a1dc56-123f-4e67-9f97-62c81d5aa765')",
        { type: ConnectionType.DuckDB }
      )
    ).toMatchObject({ title: 'Your MotherDuck trial has ended' })
  })

  it('explains the cloud proxy refusing a private host without blaming the password', () => {
    expect(diagnose(PRIVATE_HOST_MESSAGE, { password: '' })).toStrictEqual({
      hint: 'The web app reaches databases through a cloud proxy, which only connects to public hosts. Run this connection on a machine (Edit → Runs on), or open it in the desktop app.',
      title: "The web app can't reach a private host",
    })
  })

  describe('redacts the saved secrets', () => {
    it('in a title a driver echoes', () => {
      expect(
        diagnose('database "hunter2" does not exist', { password: 'hunter2' })
          ?.title
      ).toBe('Database "[REDACTED]" doesn\'t exist')
    })

    it('in a hint a rule builds from the connection', () => {
      expect(
        diagnose('unable to open database file', {
          database: '/data/hunter2.db',
          password: 'hunter2',
          type: ConnectionType.SQLite,
        })?.hint
      ).not.toContain('hunter2')
    })

    it('after the SSH prefix comes off the hint', () => {
      expect(
        diagnose(`${SSH_TUNNEL_ERROR}SSH connection failed: bad key`, {
          ssh: { ...EMPTY_SSH_TUNNEL, password: 'SSH' },
        })?.hint
      ).toBe('[REDACTED] connection failed: bad key')
    })

    it('without stopping a rule that matches the same word', () => {
      expect(
        diagnose('password authentication failed for user "me"', {
          password: 'authentication',
        })?.title
      ).toBe('Wrong user or password')
    })
  })

  describe('while offline', () => {
    it.each([
      'getaddrinfo ENOTFOUND db.acme.io',
      'connect ETIMEDOUT 34.1.2.3:5432',
      'connect ENETUNREACH 34.1.2.3:5432',
    ])('blames the lost connection, not the remote host, for %s', (message) => {
      expect(diagnoseOffline(message)).toBe("You're offline")
    })

    it.each([
      [
        'connect ECONNREFUSED 34.1.2.3:3306',
        'Wrong engine for this port?',
        { port: '3306' },
      ],
      [PRIVATE_HOST_MESSAGE, "The web app can't reach a private host", {}],
      [
        'password authentication failed for user "me", timeout expired',
        'Wrong user or password',
        {},
      ],
      ['role "me" does not exist', 'User "me" doesn\'t exist', {}],
      [
        'getaddrinfo ENOTFOUND postgres',
        '"postgres" isn\'t reachable from here',
        { host: 'postgres' },
      ],
    ] as const)(
      'keeps the specific diagnosis for %s',
      (message, title, overrides) => {
        expect(diagnoseOffline(message, overrides)).toBe(title)
      }
    )

    it('keeps blaming a local database', () => {
      expect(
        diagnoseOffline('connect ECONNREFUSED 127.0.0.1:5432', {
          host: 'localhost',
        })
      ).toBe("The database isn't running here")
    })

    it('blames the lost connection when the SSH host is out of reach', () => {
      expect(
        diagnoseOffline(
          `${SSH_TUNNEL_ERROR}Can't reach the SSH host: ENOTFOUND`,
          {
            ssh: { ...EMPTY_SSH_TUNNEL, host: 'bastion.acme.io' },
          }
        )
      ).toBe("You're offline")
    })

    it.each(['bastion.acme.io', 'bastion', 'db.abc.supabase.co'])(
      'takes the session at its word that SSH host %p was never reached',
      (host) => {
        expect(
          diagnoseOffline(tunnelError(SSH_HOST_TIMEOUT).message, {
            ssh: { ...EMPTY_SSH_TUNNEL, host },
          })
        ).toBe("You're offline")
      }
    )

    it.each([
      'getaddrinfo ENOTFOUND db.abc.supabase.co',
      'connect ENETUNREACH 2600:1f18::1:5432',
    ])(
      'blames the lost connection for an IPv6-only host with %s',
      (message) => {
        expect(diagnoseOffline(message, { host: 'db.abc.supabase.co' })).toBe(
          "You're offline"
        )
      }
    )

    it.each([
      "Can't reach the SSH host: ECONNREFUSED",
      "Can't reach the SSH host at bastion.internal: ENOTFOUND",
      'Timed out connecting to the SSH host at bastion.acme.io',
      "The SSH host can't resolve timeout, and your SSH user can't run docker there to look for a container of that name. Add the user to the docker group.",
    ])('keeps the SSH host the device reached to blame for %s', (message) => {
      expect(
        diagnoseOffline(`${SSH_TUNNEL_ERROR}${message}`, {
          host: 'timeout',
          ssh: { ...EMPTY_SSH_TUNNEL, host: 'bastion.acme.io' },
        })
      ).toBe("Couldn't open the SSH tunnel")
    })

    it('blames the lost connection for a request that never reached the cloud proxy', () => {
      expect(diagnoseOffline(PROXY_ERROR_MESSAGE, { host: '10.0.0.5' })).toBe(
        "You're offline"
      )
      expect(diagnose(PROXY_ERROR_MESSAGE, { password: '' })?.title).toBe(
        "Couldn't reach Tamery's cloud proxy"
      )
    })

    it.each(['Fetch failed: ENOTFOUND', 'Fetch failed', 'fetch failed'])(
      'blames the lost connection for a D1 request that failed with %p',
      (message) => {
        expect(
          diagnoseOffline(
            message,
            connectionParts.parse('d1://acc:tok@api.cloudflare.com/db-id')
          )
        ).toBe("You're offline")
      }
    )

    it.each([
      'fetch failed',
      'Fetch failed: ENOTFOUND',
      'fetch failed: UND_ERR_CONNECT_TIMEOUT',
    ])('never sends an online D1 failure %p to the host rules', (message) => {
      expect(
        diagnose(
          message,
          connectionParts.parse('d1://acc:tok@api.cloudflare.com/db-id')
        )?.title
      ).toBe("Couldn't reach Cloudflare's API")
    })

    it.each([
      ['libsql://db-acme.aws-eu-west-1.turso.io', "Couldn't reach Turso"],
      ['libsql://db-acme.aws-eu-west-1.turso.io.', "Couldn't reach Turso"],
      ['libsql://sqld.acme.io:8080', "Couldn't reach the libSQL server"],
    ])('names the libSQL server %s failed to reach', (url, title) => {
      expect(diagnose('fetch failed', connectionParts.parse(url))?.title).toBe(
        title
      )
    })

    it.each([
      'Fetch failed',
      'Fetch failed: ENOTFOUND',
      'Fetch failed: ETIMEDOUT',
      'Fetch failed: UND_ERR_CONNECT_TIMEOUT',
      'connect ECONNREFUSED 127.0.0.1:5432',
    ])('never reads a SQLite file error %p as a network failure', (message) => {
      const file = connectionParts.parse('sqlite:///data/app.db')
      expect(diagnose(message, file)).toBeNull()
      expect(diagnoseOffline(message, file)).toBeUndefined()
    })

    it('asks to start a local libSQL server instead of checking the internet', () => {
      expect(
        diagnose(
          'fetch failed',
          connectionParts.parse('libsql://localhost:8080')
        )?.hint
      ).toStartWith('Nothing answers at that address.')
    })

    it.each([
      [
        'SERVER_ERROR: Server returned HTTP status 401',
        'The libSQL server refused the auth token',
      ],
      [
        'SERVER_ERROR: Server returned HTTP status 404',
        "The libSQL server can't find that database",
      ],
    ])(
      'keeps Turso out of a self-hosted server answering %s',
      (message, title) => {
        expect(
          diagnose(message, connectionParts.parse('libsql://sqld.acme.io:8080'))
            ?.title
        ).toBe(title)
      }
    )

    it.each([
      'postgres://me:pw@localhost.:5432/app',
      'postgres://me:pw@[::ffff:127.0.0.1]:5432/app',
      'postgres://me:pw@db.internal.:5432/app',
    ])('never blames the network for %s', (url) => {
      expect(
        diagnoseOffline('connect ETIMEDOUT', connectionParts.parse(url))
      ).not.toBe("You're offline")
    })

    it('keeps blaming the connected SSH host for the database it cannot find', () => {
      expect(
        diagnoseOffline('(SSH) Channel open failure: Name does not resolve', {
          host: 'db.railway.internal',
          ssh: { ...EMPTY_SSH_TUNNEL, host: 'bastion.acme.io' },
        })
      ).toBe('The SSH host can\'t find "db.railway.internal"')
    })
  })

  it('advises a retry for an offline failure once the device is back online', () => {
    expect(adviseRetry(OFFLINE_DIAGNOSIS, true)).toMatchObject({
      title: 'This failed while you were offline',
    })
    expect(adviseRetry(OFFLINE_DIAGNOSIS, false)).toBe(OFFLINE_DIAGNOSIS)
    const hostNotFound = diagnose('getaddrinfo ENOTFOUND db.acme.io')
    expect(adviseRetry(hostNotFound, false)).toBe(hostNotFound)
  })

  it('reads the offline flag, not the title, of a cached diagnosis', () => {
    expect(adviseRetry(structuredClone(OFFLINE_DIAGNOSIS), true)?.title).toBe(
      'This failed while you were offline'
    )
    const sameTitle = { hint: '', title: OFFLINE_DIAGNOSIS.title }
    expect(adviseRetry(sameTitle, true)).toBe(sameTitle)
  })

  it('points a desktop at Runs on when Tamery Cloud does not answer', () => {
    expect(diagnose(PROXY_ERROR_MESSAGE, { password: '' })).toStrictEqual({
      hint: 'Its proxy did not answer. Try again, or set Runs on to This computer to query it from here.',
      title: "Couldn't reach Tamery's cloud proxy",
    })
  })

  it('returns nothing for an error it does not know', () => {
    expect(diagnose('something odd happened')).toBeNull()
  })
})

const diagnosePostgres = (
  code: string,
  message: string,
  overrides: Partial<ConnectionParts> = {}
) => {
  const error = toDriverError(
    Dialect.Postgres,
    Object.assign(new DatabaseError(message, message.length, 'error'), {
      code,
      severity: 'FATAL',
    })
  )
  return diagnoseConnectionError({
    desktop: true,
    error,
    message: error.message,
    online: true,
    parts: { ...parts, ...overrides },
  })
}

describe('diagnoseConnectionError with a driver error', () => {
  it('reads a wrong password from its SQLSTATE, whatever the language', () => {
    expect(
      diagnosePostgres(
        '28P01',
        'Passwort-Authentifizierung für Benutzer »me« fehlgeschlagen'
      )
    ).toMatchObject({ focus: 'password', title: 'Wrong user or password' })
  })

  it('reads a missing database from its SQLSTATE, whatever the language', () => {
    expect(
      diagnosePostgres('3D000', 'база данных «shop» не существует', {
        database: 'shop',
      })
    ).toMatchObject({
      fix: { patch: { database: 'postgres' } },
      title: "That database doesn't exist",
    })
  })

  it('keeps the same diagnosis for the English text with its code', () => {
    expect(
      diagnosePostgres('28P01', 'password authentication failed for user "me"')
        ?.title
    ).toBe(diagnose('password authentication failed for user "me"')?.title)
  })

  it('reads a code another rule does not list by its text', () => {
    expect(diagnosePostgres('28000', 'role "me" does not exist')?.title).toBe(
      'User "me" doesn\'t exist'
    )
  })
})
