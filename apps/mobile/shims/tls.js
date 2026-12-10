const { NativeModules } = require('react-native')
const TcpSocket = require('react-native-tcp-socket')

const { toNodeError } = require('./native-error')

const OPTION_KEYS = [
  'ca',
  'cert',
  'host',
  'key',
  'port',
  'rejectUnauthorized',
  'servername',
]

const nativeOptions = (options) =>
  Object.fromEntries(
    OPTION_KEYS.filter((key) => options[key] !== undefined).map((key) => [
      key,
      options[key],
    ])
  )

const pullReads = (socket) => {
  const emit = socket.emit.bind(socket)
  socket.isSessionReused = () => false
  socket.emit = (event, ...args) => {
    if (event === 'error') {
      socket.failed = true
      if (!(args[0] instanceof Error)) {
        args[0] = toNodeError(args[0])
      }
    }
    const handled = emit(event, ...args)
    if (event === 'data') {
      NativeModules.TcpSockets.readNext(socket._id)
    }
    return handled
  }
}

const connect = (options, onSecureConnect) => {
  if (!options.socket) {
    const socket = TcpSocket.connectTLS(nativeOptions(options), onSecureConnect)
    pullReads(socket)
    return socket
  }

  options.socket._upgraded = true
  const socket = new TcpSocket.TLSSocket(options.socket, nativeOptions(options))
  pullReads(socket)
  NativeModules.TcpSockets.readNext(socket._id)
  Object.defineProperties(socket, {
    readable: { get: () => true },
    writable: { get: () => true },
  })
  if (onSecureConnect) {
    socket.once('secureConnect', onSecureConnect)
  }
  // WARN(engine): secureConnect fires on a timer, not after the handshake (as the library's own connectTLS does); it holds only because GCDAsyncSocket queues writes until TLS is up.
  setTimeout(() => {
    if (!socket.failed) {
      socket.emit('secureConnect')
    }
  }, 0)
  return socket
}

module.exports = {
  TLSSocket: TcpSocket.TLSSocket,
  connect,
  createSecureContext: (options = {}) => ({ ...options, context: options }),
}
