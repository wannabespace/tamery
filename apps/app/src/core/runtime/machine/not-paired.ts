import type { MachineRoute } from './pairing'

export const getNotPairedMessage = ({
  isTeammate,
  name,
}: Pick<MachineRoute, 'isTeammate' | 'name'>) =>
  isTeammate
    ? 'This connection runs through a teammate’s computer. Open it and click Connect.'
    : `This connection runs on ${name}. Connect this app to it in Settings → Machines.`
