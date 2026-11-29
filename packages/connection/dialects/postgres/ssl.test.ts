import { describe, expect, it } from 'bun:test'

import { readConnectionString } from '../../parse-connection-string'
import { defaultSSLConfig, getLibpqSslMode, parseSSLConfig } from './ssl'

describe('SSL Configuration', () => {
  it('should parse sslmode=disable', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=disable'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toBe(false)
  })

  it('should parse sslmode=require', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=require'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      rejectUnauthorized: false,
    })
  })

  it('should parse sslmode=prefer', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=prefer'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      rejectUnauthorized: false,
    })
  })

  it('should parse sslmode=verify-ca without sslrootcert', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-ca'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({})
  })

  it('should parse sslmode=verify-ca with sslrootcert', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-ca&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
    })
  })

  it('should parse sslmode=verify with sslrootcert (Supabase pooler)', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
    })
  })

  it('should parse sslmode=verify without sslrootcert', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({ rejectUnauthorized: true })
  })

  it('should parse invalid sslmode', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=invalid'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({})
  })

  it('should parse sslmode=verify-full without sslrootcert', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-full&sslcert=/path/to/cert.pem&sslkey=/path/to/key.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      cert: '/path/to/cert.pem',
      key: '/path/to/key.pem',
    })
  })

  it('should parse sslmode=verify-full with sslrootcert only', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-full&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
    })
  })

  it('should throw error for sslmode=disable with SSL parameters', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=disable&sslcert=/path/to/cert.pem'
    )

    expect(() => parseSSLConfig(connectionString.searchParams)).toThrow(
      'sslmode=disable cannot be used with SSL certificate parameters (sslcert, sslkey, sslrootcert, sslpassword, sslservername)'
    )
  })

  it('should parse sslmode=verify-full with SSL certificates', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-full&sslcert=/path/to/cert.pem&sslkey=/path/to/key.pem&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
      cert: '/path/to/cert.pem',
      key: '/path/to/key.pem',
    })
  })

  it('should parse sslmode=verify-full with all SSL parameters', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=verify-full&sslcert=/path/to/cert.pem&sslkey=/path/to/key.pem&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
      cert: '/path/to/cert.pem',
      key: '/path/to/key.pem',
    })
  })

  it('should parse SSL parameters without sslmode', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslcert=/path/to/cert.pem&sslkey=/path/to/key.pem&sslrootcert=/path/to/ca.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      ca: '/path/to/ca.pem',
      cert: '/path/to/cert.pem',
      key: '/path/to/key.pem',
    })
  })

  it('should handle sslmode=require with SSL parameters (parameters should be merged)', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=require&sslcert=/path/to/cert.pem&sslkey=/path/to/key.pem'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      cert: '/path/to/cert.pem',
      key: '/path/to/key.pem',
    })
  })

  it('should handle sslmode=require without SSL parameters (should return true)', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=require'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toEqual({
      rejectUnauthorized: false,
    })
  })

  it('should parse ssl parameter (true/false, 1/0, case insensitive)', () => {
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=true'
        ).searchParams
      )
    ).toBe(true)
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=1'
        ).searchParams
      )
    ).toBe(true)
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=TRUE'
        ).searchParams
      )
    ).toBe(true)
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=false'
        ).searchParams
      )
    ).toBe(false)
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=0'
        ).searchParams
      )
    ).toBe(false)
    expect(
      parseSSLConfig(
        readConnectionString(
          'postgresql://user:password@localhost:5432/mydb?ssl=FALSE'
        ).searchParams
      )
    ).toBe(false)
  })

  it('should prioritize sslmode over ssl parameter', () => {
    const connectionString = readConnectionString(
      'postgresql://user:password@localhost:5432/mydb?sslmode=disable&ssl=true'
    )
    const config = parseSSLConfig(connectionString.searchParams)

    expect(config).toBe(false)
  })
})

describe('getLibpqSslMode', () => {
  it.each([
    ['', 'require'],
    ['?sslmode=disable', 'disable'],
    ['?sslmode=prefer', 'require'],
    ['?sslmode=require', 'require'],
    ['?sslmode=no-verify', 'require'],
    ['?sslmode=verify', 'verify-full'],
    ['?sslmode=verify-ca&sslrootcert=/ca.pem', 'verify-ca'],
    ['?sslmode=verify-full&sslrootcert=/ca.pem', 'verify-full'],
    ['?sslmode=require&sslrootcert=/ca.pem', 'verify-full'],
    ['?ssl=true', 'verify-full'],
  ])('maps "%s" to libpq sslmode %s', (query, expected) => {
    const { searchParams } = readConnectionString(
      `postgresql://user:password@localhost:5432/mydb${query}`
    )

    expect(
      getLibpqSslMode(
        parseSSLConfig(searchParams) ?? defaultSSLConfig,
        searchParams.get('sslmode')
      )
    ).toBe(expected)
  })
})
