import { describe, expect, it, spyOn } from 'bun:test'

import { Effect, Logger, Redacted } from 'effect'

import { jsonLogger, sanitizeLogData } from './sanitize-log'

const logged = (data: unknown) => JSON.stringify(sanitizeLogData(data))

describe('sanitizeLogData', () => {
  it('redacts the input a failed validation carries inside its error', () => {
    const cause = Object.assign(new Error('Input validation failed'), {
      invalidData: {
        connectionString: 'postgres://u:hunter2@h/db',
        password: 'pin1',
      },
    })
    const text = logged({ error: { cause } })
    expect(text).toContain('Input validation failed')
    expect(text).not.toContain('hunter2')
    expect(text).not.toContain('pin1')
  })

  it('redacts credentials inside free text', () => {
    const text = logged({
      input: {
        messages: [
          {
            text: 'connect to postgres://admin:s3cr%2Ft@db.example.com:5432/app',
          },
        ],
        sql: "CREATE USER MAPPING FOR me SERVER s OPTIONS (password 'x'); -- Server=h;User Id=sa;Password=Pa55;",
        url: 'libsql://db.turso.io?authToken=eyJtoken&tls=1',
      },
    })
    expect(text).not.toContain('s3cr')
    expect(text).not.toContain('Pa55')
    expect(text).not.toContain('eyJtoken')
    expect(text).toContain('db.example.com')
  })

  it('redacts every secret a string carries, not only the first kind', () => {
    const text = logged({
      error:
        'postgres://u:hun@ter2@db.example.com/app?ssh_password=SSHPW&ssh_key=PRIVKEY&ssh_passphrase=PP&sslpassphrase=SP&sslpfx=PFX&http_header_authorization=Basic%20AUTH&authMechanismProperties=AWS_SESSION_TOKEN:AWSTOK',
    })
    for (const secret of [
      'hun',
      'ter2',
      'SSHPW',
      'PRIVKEY',
      'PP',
      'SP',
      'PFX',
      'AUTH',
      'AWSTOK',
    ]) {
      expect(text).not.toContain(secret)
    }
    expect(text).toContain('db.example.com/app')
  })

  it.each([
    [
      'a query value holding a semicolon',
      'mysql://h/db?ssh_password=prefix;SECRET&x=1',
    ],
    ['a percent-encoded param name', 'mysql://h/db?%73sh_key=SECRET'],
    ['an Authorization header', 'Authorization: Bearer SECRET'],
    ['an Authorization value with its scheme', 'authorization=Basic SECRET'],
  ])('redacts %s', (_case, error) => {
    expect(logged({ error })).not.toContain('SECRET')
  })

  it('redacts the bound values of a failed query, wrapped errors included', () => {
    const driver = Object.assign(new Error('duplicate key value'), {
      detail: 'Key (token)=(SESSIONTOKEN) already exists.',
    })
    const query = Object.assign(
      new Error(
        'Failed query: insert into "session" values ($1, $2)\nparams: SESSIONTOKEN,first line\nSECONDLINE',
        { cause: driver }
      ),
      { params: ['SESSIONTOKEN', 'first line\nSECONDLINE'] }
    )
    const text = logged(new Error('Failed to get session', { cause: query }))
    expect(text).not.toContain('SESSIONTOKEN')
    expect(text).not.toContain('SECONDLINE')
    expect(text).toContain('Failed query: insert')
  })

  it('keeps an email after a connection string', () => {
    const text = logged({
      error: 'postgres://u:pw@h failed for me@example.com',
    })
    expect(text).not.toContain('pw@')
    expect(text).toContain('me@example.com')
  })
})

describe('jsonLogger', () => {
  it('logs one JSON line without a Redacted value or a connection string password', () => {
    const lines: unknown[] = []
    const stderr = spyOn(console, 'error').mockImplementation((line) => {
      lines.push(line)
    })
    Effect.runSync(
      Effect.logError(
        'query failed',
        new Error('connect postgres://admin:hunter2@db.test/app failed')
      ).pipe(
        Effect.annotateLogs({
          dsn: 'postgres://admin:hunter2@db.test/app',
          path: '/rpc/queries/run',
          resolved: Redacted.make('t0k3n'),
        }),
        Effect.provide(Logger.layer([jsonLogger(false)]))
      )
    )
    stderr.mockRestore()

    expect(lines).toHaveLength(1)
    expect(String(lines[0])).not.toContain('hunter2')
    expect(String(lines[0])).not.toContain('t0k3n')
    expect(JSON.parse(String(lines[0]))).toMatchObject({
      dsn: 'postgres://admin:[REDACTED]@db.test/app',
      level: 'ERROR',
      path: '/rpc/queries/run',
    })
  })

  it('redacts the fields of a failure and a defect before it renders the cause', () => {
    const lines: unknown[] = []
    const stderr = spyOn(console, 'error').mockImplementation((line) => {
      lines.push(line)
    })
    const query = new Error('Failed query: select 1\nparams: SESSIONTOKEN')
    Effect.runSync(
      Effect.fail({ apiKey: 'sk-live', password: 'hunter2' }).pipe(
        Effect.catchCause((cause) => Effect.logError('failed', cause)),
        Effect.andThen(
          Effect.die(query).pipe(
            Effect.catchCause((cause) => Effect.logError('died', cause))
          )
        ),
        Effect.provide(Logger.layer([jsonLogger(false)]))
      )
    )
    stderr.mockRestore()

    expect(lines).toHaveLength(2)
    for (const line of lines) {
      expect(String(line)).not.toContain('hunter2')
      expect(String(line)).not.toContain('sk-live')
      expect(String(line)).not.toContain('SESSIONTOKEN')
    }
    expect(String(lines[0])).toContain('[REDACTED]')
    expect(String(lines[1])).toContain('Failed query: select 1')
  })

  it('links a log inside a span to its Cloud Trace', () => {
    const lines: unknown[] = []
    const stdout = spyOn(console, 'info').mockImplementation((line) => {
      lines.push(line)
    })
    Effect.runSync(
      Effect.logInfo('rpc').pipe(
        Effect.withSpan('request'),
        Effect.provide(Logger.layer([jsonLogger(false, 'tamery')]))
      )
    )
    stdout.mockRestore()

    expect(JSON.parse(String(lines[0]))).toMatchObject({
      'logging.googleapis.com/trace': expect.stringMatching(
        /^projects\/tamery\/traces\/[\da-f]{32}$/u
      ),
    })
  })
})
