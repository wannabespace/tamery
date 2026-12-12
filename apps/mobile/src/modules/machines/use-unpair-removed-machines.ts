import { useEffect } from 'react'

import { getCollections } from '~/core/collections'
import { machine } from '~/core/machine/machine'
import { machinePairings } from '~/core/machine/pairings'
import { runtime } from '~/core/runtime'

/** WARN(engine): `includeInitialState`, or TanStack DB never reports the delete of a row loaded before the subscription. */
export const useUnpairRemovedMachines = () => {
  useEffect(() => {
    const { machinesCollection } = getCollections()
    const subscription = machinesCollection.subscribeChanges(
      (changes) => {
        for (const change of changes) {
          const pairing =
            change.type === 'delete' &&
            !machinesCollection.has(change.key) &&
            machinePairings.get()[change.key]
          if (pairing) {
            void runtime.runPromise(machine.unpair(pairing))
          }
        }
      },
      { includeInitialState: true }
    )
    return () => subscription.unsubscribe()
  }, [])
}
