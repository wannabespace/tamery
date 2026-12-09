const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')

const config = getDefaultConfig(__dirname)

const fromHere = (name) => require.resolve(name, { paths: [__dirname] })
const shim = (file) => path.join(__dirname, 'shims', file)

const nodeBuiltins = {
  net: shim('net.js'),
  tls: shim('tls.js'),
  dns: shim('dns.js'),
  'dns/promises': shim('dns.js'),
  fs: shim('fs.js'),
  'fs/promises': shim('fs.js'),
  url: shim('url.js'),
  timers: shim('timers.js'),
  os: shim('empty.js'),
  http: shim('empty.js'),
  https: shim('empty.js'),
  zlib: shim('empty.js'),
  crypto: fromHere('react-native-quick-crypto'),
  stream: fromHere('stream-browserify'),
  events: fromHere('events/'),
  buffer: fromHere('buffer/'),
  util: fromHere('util/'),
  'util/types': fromHere('util/support/types.js'),
  process: fromHere('process/browser.js'),
  path: fromHere('path-browserify'),
  string_decoder: fromHere('string_decoder/'),
}

const mobileSibling = (moduleName) =>
  moduleName.replace(
    /(?<extension>\.[cm]?[jt]sx?)?$/u,
    (extension) => `.mobile${extension}`
  )

const isWorkspaceImport = (context, moduleName) =>
  (moduleName.startsWith('.') || moduleName.startsWith('@tamery/')) &&
  !context.originModulePath.includes('/node_modules/')

const resolveMobileSibling = (context, moduleName, platform) => {
  try {
    return context.resolveRequest(context, mobileSibling(moduleName), platform)
  } catch {
    return null
  }
}

// WARN(engine): `x.mobile.ts` replaces `x.ts` for workspace imports only (the seams in packages/*); Metro's `.native` suffix is deliberately not used.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const builtin = nodeBuiltins[moduleName.replace(/^node:/u, '')]
  if (builtin) {
    return { type: 'sourceFile', filePath: builtin }
  }
  const sibling = isWorkspaceImport(context, moduleName)
    ? resolveMobileSibling(context, moduleName, platform)
    : null
  return sibling ?? context.resolveRequest(context, moduleName, platform)
}

module.exports = config
