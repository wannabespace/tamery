import { Result } from 'better-result'
import { Schema } from 'effect'

const MOTHERDUCK_HOST = 'pg.us-east-1-aws.motherduck.com'
const MOTHERDUCK_REGION = /^(?<cloud>[a-z]+)-(?<region>[a-z\d-]+)$/u
const decodeMotherduckClaims = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      mdRegion: Schema.String.check(Schema.isPattern(MOTHERDUCK_REGION)),
    })
  )
)

export const getMotherduckHost = (token: string) =>
  Result.try(() => {
    const payload = token.split('.')[1] ?? ''
    const { mdRegion } = decodeMotherduckClaims(
      atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
    )
    const { cloud, region } = MOTHERDUCK_REGION.exec(mdRegion)?.groups ?? {}
    return `pg.${region}-${cloud}.motherduck.com`
  }).unwrapOr(MOTHERDUCK_HOST)
