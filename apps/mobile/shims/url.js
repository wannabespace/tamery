module.exports = {
  URL: globalThis.URL,
  URLSearchParams: globalThis.URLSearchParams,
  fileURLToPath: (url) => String(url).replace(/^file:\/\//u, ''),
  parse: (url) => new URL(url),
  pathToFileURL: (path) => new URL(`file://${path}`),
}
