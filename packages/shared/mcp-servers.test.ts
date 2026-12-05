import { expect, test } from 'bun:test'

import {
  describeMcpFailure,
  findMcpTool,
  getMcpCallTitle,
  getMcpToolLabel,
  getMcpToolName,
  getMcpToolTitle,
  isLoopbackUrl,
  limitMcpResponses,
  listMcpServerTools,
} from './mcp-servers'

const schema = { type: 'object' }

test('tools whose names collide once made model-safe are left out, never merged', async () => {
  const tools = await listMcpServerTools(
    {
      listTools: () =>
        Promise.resolve({
          tools: [
            { inputSchema: schema, name: 'issues.search' },
            { inputSchema: schema, name: 'issues-search' },
            { inputSchema: schema, name: 'create_issue' },
            { inputSchema: schema, name: 'has space' },
            { inputSchema: { big: 'x'.repeat(20_000) }, name: 'huge' },
          ],
        }),
    },
    new AbortController().signal
  )

  expect(tools.map(({ name }) => name)).toEqual(['create_issue'])
})

test('a model tool name names exactly one tool or none', () => {
  const tool = { name: 'search' }
  const first = { id: '019adf00-0000-7000-8000-0000aaaaaaaa', tools: [tool] }
  const second = { id: '019adf00-0000-7000-8000-0000bbbbbbbb', tools: [tool] }
  const sameKey = { id: '019adf11-0000-7000-8000-1111aaaaaaaa', tools: [tool] }

  expect(
    findMcpTool([first, second], getMcpToolName(second.id, 'search'))?.server
  ).toBe(second)
  expect(
    findMcpTool([first, sameKey], getMcpToolName(first.id, 'search'))
  ).toBeNull()
})

test('only this computer counts as a server on this computer', () => {
  expect(isLoopbackUrl('http://127.0.0.1:29979/mcp')).toBe(true)
  expect(isLoopbackUrl('http://localhost:3000/mcp')).toBe(true)
  expect(isLoopbackUrl('http://[::1]/mcp')).toBe(true)
  expect(isLoopbackUrl('http://169.254.169.254/latest')).toBe(false)
  expect(isLoopbackUrl('http://192.168.1.10/mcp')).toBe(false)
  expect(isLoopbackUrl('http://user:pass@127.0.0.1/mcp')).toBe(false)
  expect(isLoopbackUrl('file:///etc/passwd')).toBe(false)
})

test('an answer past the size cap fails instead of filling memory', async () => {
  const limited = limitMcpResponses(() =>
    Promise.resolve(new Response('x'.repeat(5 * 1024 * 1024)))
  )
  const response = await limited('https://mcp.test')
  const failure = await response.text().catch((error: unknown) => error)

  expect(describeMcpFailure(failure)).toBe(
    "The app's server sent more than 4 MB."
  )
})

test("a failure never repeats the server's words", () => {
  const echoed = Object.assign(new Error('Bearer secret-token'), {
    code: 401,
  })

  expect(describeMcpFailure(echoed)).toBe(
    "The app's server answered with HTTP 401."
  )
  expect(describeMcpFailure(new Error('secret-token'))).toBe(
    "Tamery couldn't reach the app's server."
  )
})

test('an MCP call shows the server this device knows, then the title it was made with, then its model tool name', () => {
  const call = { toolName: 'mcp__a9416ab5__qa_inventory_lookup' }
  const titled = {
    ...call,
    toolMetadata: { title: 'Warehouse: Look up stock' },
  }
  const found = { server: { name: 'Stock' }, tool: { title: 'Find stock' } }

  expect(getMcpCallTitle(titled, found)).toBe('Stock: Find stock')
  expect(getMcpCallTitle(titled, null)).toBe('Warehouse: Look up stock')
  expect(getMcpCallTitle(call, null)).toBe('a9416ab5: qa_inventory_lookup')
})

test('a tool without a readable title is labelled by its name', () => {
  const name = 'qa_inventory_lookup'

  expect(getMcpToolLabel({ name, title: null })).toBe(name)
  expect(getMcpToolLabel({ name, title: '' })).toBe(name)
  expect(getMcpToolLabel({ name, title: ' \u200B\n' })).toBe(name)
})

test('a label drops bidi, control and zero-width characters and keeps right-to-left text', () => {
  expect(
    getMcpToolTitle('Ware\u202Ehouse\u2066', 'Look\nup\u200B stock\u0007')
  ).toBe('Warehouse: Look up stock')
  expect(getMcpToolTitle('מחסן', 'חיפוש מלאי')).toBe('מחסן: חיפוש מלאי')
  expect(
    getMcpCallTitle(
      { toolMetadata: { title: 'Stock:\u202E kcots' }, toolName: 'mcp__a' },
      null
    )
  ).toBe('Stock: kcots')
})
