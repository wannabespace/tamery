module.exports = {
  lookup: (host, options, done) =>
    (typeof options === 'function' ? options : done)(null, host, 4),
  promises: {
    lookup: (host) => Promise.resolve({ address: host, family: 4 }),
  },
}
