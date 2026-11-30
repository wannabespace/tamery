import { Data } from 'effect'

export class SessionRefused extends Data.TaggedError('SessionRefused')<{
  message: string
}> {}
