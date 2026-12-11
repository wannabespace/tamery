import type { MachineRoute } from './pairing'

export const getNotPairedMessage = ({
  isTeammate,
  name,
}: Pick<MachineRoute, 'isTeammate' | 'name'>) =>
  isTeammate
    ? `This connection runs on ${name}. Open it to ask for access.`
    : `This connection runs on ${name}. Connect this app to it in Settings → Machines.`
