module.exports = {
  clearImmediate: globalThis.clearImmediate ?? clearTimeout,
  clearInterval,
  clearTimeout,
  setImmediate:
    globalThis.setImmediate ?? ((fn, ...args) => setTimeout(fn, 0, ...args)),
  setInterval,
  setTimeout,
}
