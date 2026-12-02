import { device, exchange, listen, publish } from './routers/account/challenge'
import { attest, verify } from './routers/account/machine'
import * as connectionMachines from './routers/connection-machines'
import * as machines from './routers/machines'
import { MachinesRpcs } from './rpcs'

export const machinesHandlers = MachinesRpcs.toLayer({
  'account.challenge.device': device,
  'account.challenge.exchange': exchange,
  'account.challenge.listen': listen,
  'account.challenge.publish': publish,
  'account.machine.attest': attest,
  'account.machine.verify': verify,
  'connectionMachines.create': connectionMachines.create,
  'connectionMachines.events': connectionMachines.events,
  'connectionMachines.remove': connectionMachines.remove,
  'connectionMachines.sync': connectionMachines.sync,
  'connectionMachines.update': connectionMachines.update,
  'machines.events': machines.events,
  'machines.register': machines.register,
  'machines.remove': machines.remove,
  'machines.sync': machines.sync,
})
