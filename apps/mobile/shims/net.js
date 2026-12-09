const { NativeModules } = require('react-native')
const TcpSocket = require('react-native-tcp-socket')

const { toNodeError } = require('./native-error')

class Socket extends TcpSocket.Socket {
  connect(...args) {
    let [options, host, callback] = args
    if (typeof options === 'number' || typeof options === 'string') {
      if (typeof host === 'function') {
        callback = host
        host = undefined
      }
      options = { host, port: options }
    }
    return super.connect(options, callback)
  }

  emit(event, ...args) {
    if (event === 'error' && !(args[0] instanceof Error)) {
      args[0] = toNodeError(args[0])
    }
    const handled = super.emit(event, ...args)
    if (event === 'data' && !this._upgraded) {
      NativeModules.TcpSockets.readNext(this._id)
    }
    return handled
  }

  get writable() {
    return this.readyState === 'open' || this.readyState === 'writeOnly'
  }

  get readable() {
    return this.readyState === 'open' || this.readyState === 'readOnly'
  }

  ref() {
    return this
  }

  unref() {
    return this
  }
}

const connect = (...args) => new Socket().connect(...args)

module.exports = {
  Socket,
  connect,
  createConnection: connect,
  isIP: TcpSocket.isIP,
  isIPv4: TcpSocket.isIPv4,
  isIPv6: TcpSocket.isIPv6,
}
