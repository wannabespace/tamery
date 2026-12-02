import { Context } from 'effect'

export class RequestInfo extends Context.Service<
  RequestInfo,
  {
    readonly clientIp: string | null
    readonly headers: Headers
    readonly log: (data: Record<string, unknown>) => void
  }
>()('proxy/RequestInfo') {}
