import type { MachineRoute } from './pairing'

export const getNotPairedMessage = (name: string) =>
  `This connection runs on ${name}. Connect this browser to it in Settings → Machines.`

export class MachineNotPairedError extends Error {
  readonly route: MachineRoute

  constructor(route: MachineRoute) {
    super(getNotPairedMessage(route.name))
    this.name = 'MachineNotPairedError'
    this.route = route
  }
}
