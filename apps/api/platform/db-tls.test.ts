import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { getDbConnection } from './db-tls'

const ca = path.join(mkdtempSync(path.join(tmpdir(), 'db-tls-')), 'ca.pem')
writeFileSync(ca, 'CA')

const connect = (params: string) =>
  getDbConnection(`postgresql://app:secret@10.0.0.3:5432/tamery?${params}`)

describe('getDbConnection', () => {
  test('the production shape, sslmode=no-verify, is TLS without verification', () => {
    expect(connect('sslmode=no-verify')).toEqual({
      ssl: { rejectUnauthorized: false },
      url: 'postgresql://app:secret@10.0.0.3:5432/tamery',
    })
  })

  test('keeps every other parameter in the url', () => {
    expect(
      connect('application_name=api&sslmode=require&connect_timeout=5').url
    ).toBe(
      'postgresql://app:secret@10.0.0.3:5432/tamery?application_name=api&connect_timeout=5'
    )
  })

  test('no TLS setting is plaintext, like pg', () => {
    expect(connect('').ssl).toBe(false)
  })

  test.each([
    ['ssl=true', true],
    ['ssl=1', true],
    ['ssl=0', false],
    ['sslmode=disable', false],
    [`sslmode=disable&sslrootcert=${ca}`, false],
  ])('%s', (params, ssl) => {
    expect(connect(params).ssl).toBe(ssl)
  })

  test.each(['prefer', 'require', 'verify-ca', 'verify-full'])(
    'sslmode=%s verifies the certificate and host, like pg',
    (mode) => {
      expect(connect(`sslmode=${mode}`).ssl).toEqual({})
    }
  )

  test('sslrootcert, sslcert and sslkey are read from their files', () => {
    expect(
      connect(
        `sslmode=verify-full&sslrootcert=${ca}&sslcert=${ca}&sslkey=${ca}`
      ).ssl
    ).toEqual({ ca: 'CA', cert: 'CA', key: 'CA' })
  })

  test('a certificate param alone turns on verified TLS', () => {
    expect(connect(`sslrootcert=${ca}`).ssl).toEqual({ ca: 'CA' })
  })

  test.each(['prefer', 'require', 'no-verify'])(
    'uselibpqcompat with sslmode=%s and no CA skips verification',
    (mode) => {
      expect(connect(`uselibpqcompat=true&sslmode=${mode}`).ssl).toEqual({
        rejectUnauthorized: false,
      })
    }
  )

  test.each(['require', 'verify-ca'])(
    'uselibpqcompat with sslmode=%s and a CA checks the chain, not the host',
    (mode) => {
      const { ssl } = connect(
        `uselibpqcompat=true&sslmode=${mode}&sslrootcert=${ca}`
      )
      expect(ssl).toMatchObject({ ca: 'CA' })
      expect(typeof ssl === 'object' && ssl.checkServerIdentity).toBeFunction()
      expect(typeof ssl === 'object' && ssl.rejectUnauthorized).toBeUndefined()
    }
  )

  test('uselibpqcompat with sslmode=verify-full verifies the host', () => {
    expect(
      connect(`uselibpqcompat=true&sslmode=verify-full&sslrootcert=${ca}`).ssl
    ).toEqual({ ca: 'CA' })
  })

  test.each([
    'sslmode=allow',
    'sslmode=bogus',
    'sslmode=',
    'ssl=yes',
    'uselibpqcompat=true&sslmode=verify-ca',
  ])('%s fails instead of connecting', (params) => {
    expect(() => connect(params)).toThrow()
  })

  test('a string that is not a URL fails without echoing it', () => {
    expect(() => getDbConnection('postgres://app:secret@[bad')).toThrow(
      'DATABASE_URL is not a URL'
    )
  })

  test('a missing certificate file fails', () => {
    expect(() =>
      connect('sslmode=verify-full&sslrootcert=/missing/ca.pem')
    ).toThrow()
  })
})
