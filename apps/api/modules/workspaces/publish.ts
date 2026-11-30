import type { Publisher } from '@orpc/publisher'

export const publishToUsers = async <TPayload extends object>(
  publisher: Publisher<Record<string, TPayload>>,
  userIds: string[],
  payloads: TPayload[]
) => {
  await Promise.all(
    userIds.flatMap((userId) =>
      payloads.map((payload) => publisher.publish(userId, payload))
    )
  )
}
