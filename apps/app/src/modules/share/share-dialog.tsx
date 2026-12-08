import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'
import { useIsMutating } from '@tanstack/react-query'
import { useState } from 'react'

import { rpc } from '~/core/api/rpc'
import { useConnectionContext } from '~/core/connection/route'

import { ShareLinkField } from './share-link'
import { ShareLinkForm } from './share-link-form'
import { useShareView } from './use-share-view'
import { sameShareView, useTableShare } from './use-table-share'

const ShareDialogBody = ({
  schema,
  table,
}: {
  schema: string
  table: string
}) => {
  const { shares } = useTableShare(schema, table)
  const view = useShareView(schema, table)
  const [linkId, setLinkId] = useState<string | null>(
    () => shares.find((entry) => sameShareView(entry.view, view))?.id ?? null
  )
  const { connectionResource } = useConnectionContext()
  const saveKey = [
    ...rpc.SaveShare.key(),
    connectionResource.id,
    schema,
    table,
    linkId,
  ]
  const saving = useIsMutating({ mutationKey: saveKey }) > 0
  const share = shares.find(({ id }) => id === linkId) ?? null
  const linkItems = [
    ...shares.map(({ id, name }) => ({ label: name, value: id })),
    { label: 'New link', value: null },
  ]

  return (
    <>
      <DialogHeader>
        <DialogTitle>{share ? 'Shared table' : 'Share table'}</DialogTitle>
        <DialogDescription data-mask>{`${schema}.${table}`}</DialogDescription>
      </DialogHeader>
      {shares.length > 0 && (
        <Select
          items={linkItems}
          value={linkId}
          disabled={saving}
          onValueChange={setLinkId}
        >
          <SelectTrigger aria-label="Shared links">
            <SelectValue data-mask />
          </SelectTrigger>
          <SelectContent>
            {shares.map(({ id, name }) => (
              <SelectItem key={id} value={id}>
                <span data-mask>{name}</span>
              </SelectItem>
            ))}
            <SelectItem value={null}>New link</SelectItem>
          </SelectContent>
        </Select>
      )}
      {share && <ShareLinkField shareId={share.id} />}
      <ShareLinkForm
        key={linkId}
        saveKey={saveKey}
        saving={saving}
        share={share}
        view={view}
        onCreated={setLinkId}
      />
    </>
  )
}

export const ShareDialog = (props: { schema: string; table: string }) => (
  <DialogContent>
    <ShareDialogBody {...props} />
  </DialogContent>
)
