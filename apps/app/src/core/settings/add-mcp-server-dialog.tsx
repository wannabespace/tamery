import { Dialog, DialogContent } from '@tamery/ui/components/dialog'

import { AddMcpServerForm } from './add-mcp-server-form'

export const AddMcpServerDialog = ({
  onAdded,
  onOpenChange,
  open,
}: {
  onAdded: (id: string, authorizationUrl: string | null) => void
  onOpenChange: (open: boolean) => void
  open: boolean
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <AddMcpServerForm onAdded={onAdded} />
    </DialogContent>
  </Dialog>
)
