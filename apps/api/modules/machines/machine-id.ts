import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'

export const toMachineId = (machineId: string) =>
  machineId === TAMERY_CLOUD ? TAMERY_CLOUD : machineIdSchema.parse(machineId)
