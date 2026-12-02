import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@tamery/ui/components/field'
import { Input } from '@tamery/ui/components/input'
import { Textarea } from '@tamery/ui/components/textarea'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { mcpServersQueryOptions } from '~/core/user/mcp-servers'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

const parseHeaders = (text: string) =>
  text.split('\n').flatMap((line) => {
    const colon = line.indexOf(':')
    const name = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    return colon > 0 && name && value ? [{ name, value }] : []
  })

export const AddMcpServerDialog = ({
  onAdded,
  onOpenChange,
  open,
}: {
  onAdded: (id: string, authorizationUrl: string | null) => void
  onOpenChange: (open: boolean) => void
  open: boolean
}) => {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [headers, setHeaders] = useState('')
  const { error, isPending, mutate, reset } = useMutation({
    ...orpc.account.mcpServers.add.mutationOptions(),
    meta: { event: 'mcp_server_added' },
    onSuccess: async ({ authorizationUrl, id }) => {
      await queryClient.invalidateQueries({
        queryKey: mcpServersQueryOptions.queryKey,
      })
      onAdded(id, authorizationUrl)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          setName('')
          setUrl('')
          setHeaders('')
          reset()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add MCP server</DialogTitle>
          <DialogDescription>
            Its tools reach the chat and your agents. A public HTTPS server runs
            through Tamery and may ask you to sign in; one on this computer,
            such as Paper Desktop, runs in the desktop app. Headers are stored
            encrypted and never shown again.
          </DialogDescription>
        </DialogHeader>
        <form
          id="mcp-server-form"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            mutate({ headers: parseHeaders(headers), name, url })
          }}
        >
          <Field>
            <FieldLabel htmlFor="mcp-server-name">Name</FieldLabel>
            <Input
              autoFocus
              data-mask
              id="mcp-server-name"
              autoComplete="off"
              placeholder="Jira"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="mcp-server-url">URL</FieldLabel>
            <Input
              data-mask
              id="mcp-server-url"
              variant="code"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://mcp.atlassian.com/v2/mcp"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="mcp-server-headers">
              Headers (optional)
            </FieldLabel>
            <Textarea
              data-mask
              id="mcp-server-headers"
              autoComplete="off"
              spellCheck={false}
              placeholder="Authorization: Bearer …"
              value={headers}
              onChange={(event) => setHeaders(event.target.value)}
            />
            <FieldDescription>
              One per line. Leave empty for a server you sign in to.
            </FieldDescription>
          </Field>
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="wrap-anywhere">
                {error.message}
              </AlertDescription>
            </Alert>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            type="submit"
            form="mcp-server-form"
            disabled={isPending || !name.trim() || !url.trim()}
          >
            <LoadingContent loading={isPending}>Add</LoadingContent>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
