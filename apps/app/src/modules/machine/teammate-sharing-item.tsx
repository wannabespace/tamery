import {
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from '@tamery/ui/components/dropdown-menu'

import type { TeammateSharing } from './use-teammate-sharing'

export const TeammateSharingItem = ({
  sharing,
}: {
  sharing: TeammateSharing
}) => (
  <>
    <DropdownMenuSeparator />
    <DropdownMenuCheckboxItem
      checked={sharing.isShared}
      onCheckedChange={() => sharing.toggle()}
    >
      <span className="flex flex-col">
        <span>Teammates run it here too</span>
        <span className="text-muted-foreground text-xs">
          Through <span data-mask>{sharing.machineName}</span>. Workspace
          members connect without asking you.
        </span>
      </span>
    </DropdownMenuCheckboxItem>
  </>
)
