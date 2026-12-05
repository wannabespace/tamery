import fs from 'node:fs'

import { Uuid7 } from '@tamery/shared/schemas'
import { Result, Schema } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { configFiles } from '../config-files'

const isMachineId = Schema.is(Uuid7)

export const machineIdentity = {
  get: () => {
    const saved = machineIdentity.saved()
    if (saved) {
      return saved
    }
    const id = SecureRandom.uuidV7Unsafe()
    configFiles.write(configFiles.machineId, id)
    return id
  },
  reset: () => configFiles.remove(configFiles.machineId),
  saved: () => {
    const saved = Result.try(() =>
      fs.readFileSync(configFiles.machineId, 'utf-8').trim()
    )
    return Result.isSuccess(saved) && isMachineId(saved.success)
      ? saved.success
      : null
  },
}
