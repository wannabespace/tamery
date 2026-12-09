const unsupported = () => {
  throw new Error('fs is not available on mobile')
}

module.exports = {
  existsSync: () => false,
  promises: {},
  readFile: unsupported,
  readFileSync: unsupported,
  statSync: unsupported,
}
