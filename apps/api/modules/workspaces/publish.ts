import type { Publisher } from '@orpc/publisher'

export const publishToUsers = <TPayload extends object>(
  publisher: Publisher<Record<string, TPayload>>,
  userIds: string[],
  payloads: TPayload[]
) => {
  for (const userId of userIds) {
    for (const payload of payloads) {
      publisher.publish(userId, payload)
    }
  }
}
