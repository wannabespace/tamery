import { Schema } from 'effect'

export class MachineFailed extends Schema.TaggedError<MachineFailed>()(
  'MachineFailed',
  { message: Schema.String, reason: Schema.String }
) {}

export class MachineUnreachable extends Schema.TaggedError<MachineUnreachable>()(
  'MachineUnreachable',
  { message: Schema.String }
) {}
