import { Stream } from 'effect'

export const messages = <A>(source: Pick<NodeJS.EventEmitter, 'on' | 'off'>) =>
  Stream.fromEventListener<A>(
    {
      addEventListener: source.on.bind(source),
      removeEventListener: source.off.bind(source),
    },
    'message'
  )
