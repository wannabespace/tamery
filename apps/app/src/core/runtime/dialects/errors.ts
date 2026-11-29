import { Data } from 'effect'

export class QueryNotSent extends Data.TaggedError('QueryNotSent')<{
  message: string
}> {}
