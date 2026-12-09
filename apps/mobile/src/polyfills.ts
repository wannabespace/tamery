// WARN(engine): Never `core-js/actual/*` or `stable/*`: they swap the global Promise and recurse with React Native's own.
import 'core-js/modules/es.array.from-async'
import 'core-js/modules/es.array.to-sorted'
import 'core-js/modules/es.regexp.escape'
import 'core-js/modules/es.symbol.dispose'
import 'core-js/modules/es.uint8-array.from-base64'
import 'core-js/modules/es.uint8-array.from-hex'
import 'core-js/modules/es.uint8-array.to-base64'
import 'core-js/modules/es.uint8-array.to-hex'
import { Buffer } from 'buffer/'
import { install } from 'react-native-quick-crypto'

install()

// WARN(cast): The `buffer` package lacks only Node 24's newest statics, which no mobile code calls.
globalThis.Buffer = Buffer as unknown as typeof globalThis.Buffer
Object.assign(globalThis.process, {
  nextTick: (task: () => void) => queueMicrotask(task),
  platform: 'ios',
  version: 'v22.0.0',
  versions: {},
})

const { captureStackTrace } = Error
Error.captureStackTrace = (target, constructor) => {
  if (typeof target === 'object' && target !== null) {
    captureStackTrace?.(target, constructor)
  }
}
