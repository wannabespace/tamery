import { expect, test } from 'bun:test'

import { Schema, SchemaAST } from 'effect'

import * as ai from './ai'
import * as billing from './billing'
import * as chat from './chat'
import * as connections from './connections'
import * as http from './http'
import * as machine from './machine'
import * as machines from './machines'
import * as mcpServers from './mcp-servers'
import * as permissions from './permissions'
import * as queries from './queries'
import * as shares from './shares'

const errors = Object.entries({
  ...ai,
  ...billing,
  ...chat,
  ...connections,
  ...http,
  ...machine,
  ...machines,
  ...mcpServers,
  ...permissions,
  ...queries,
  ...shares,
}).filter(
  ([, value]) =>
    Schema.isSchema(value) &&
    typeof value === 'function' &&
    value.prototype instanceof Error
)

test.each(errors)('%s answers with an HTTP status', (_, error) => {
  expect(
    Schema.isSchema(error) && SchemaAST.resolve(error.ast)?.httpApiStatus
  ).toEqual(expect.any(Number))
})

test('a failure keeps its tag, message and status across the wire', () => {
  const codec = Schema.toCodecJson(http.Unauthorized)
  const text = JSON.stringify(Schema.encodeSync(codec)(new http.Unauthorized()))
  const wire: unknown = JSON.parse(text)
  const decoded = Schema.decodeUnknownSync(codec)(wire)
  expect(decoded).toBeInstanceOf(http.Unauthorized)
  expect(decoded.message).toBe(new http.Unauthorized().message)
  expect(http.errorStatus(decoded)).toBe(401)
})
