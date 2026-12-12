import { createStore } from 'seitu'

interface PairingCodeQuestion {
  answer: (matched: boolean) => void
  code: string
  id: string
  name: string
}

const store = createStore<PairingCodeQuestion[]>([])

export const machinePairingCodes = {
  /** WARN(security): Over the link only the user can tell the machine showed this code, so a relay that swapped the key and answers as the machine is caught here. */
  confirm: ({ code, name }: { code: string; name: string }) => {
    const id = crypto.randomUUID()
    const { promise, resolve } = Promise.withResolvers<boolean>()
    store.set((questions) => [
      ...questions,
      { answer: resolve, code, id, name },
    ])
    return promise.finally(() => {
      store.set((questions) =>
        questions.filter((question) => question.id !== id)
      )
    })
  },
  store,
}
