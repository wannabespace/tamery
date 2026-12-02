import {
  isLoopbackUrl,
  MCP_SERVER_NAME_CHARS,
} from '@tamery/shared/mcp-servers'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { FieldDescription } from '@tamery/ui/components/field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { refreshMcpServers } from '~/core/user/mcp-servers'
import { whenValid } from '~/lib/form'
import { orpc } from '~/lib/orpc'

const FORM_ID = 'mcp-server-form'
const HEADER_NAME = /^[!#$%&'*+.^`|~\w-]+$/u

interface Draft {
  headers: string
  name: string
  url: string
}

const parseHeaders = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const colon = line.indexOf(':')
      return {
        name: colon > 0 ? line.slice(0, colon).trim() : '',
        value: line.slice(colon + 1).trim(),
      }
    })

const isHttpUrl = (value: string) => {
  const url = URL.parse(value.trim())
  return (
    (url?.protocol === 'https:' || url?.protocol === 'http:') &&
    !url.username &&
    !url.password
  )
}

const draftSchema = z.custom<Draft>().and(
  z
    .object({
      headers: z
        .string()
        .refine(
          (text) =>
            parseHeaders(text).every(
              ({ name, value }) => HEADER_NAME.test(name) && value
            ),
          { error: 'Write each header as Name: value, one per line.' }
        ),
      name: z
        .string()
        .trim()
        .min(1, { error: 'Enter a name.' })
        .max(MCP_SERVER_NAME_CHARS, {
          error: `Use up to ${MCP_SERVER_NAME_CHARS} characters.`,
        }),
      url: z
        .string()
        .refine(isHttpUrl, { error: "Enter the server's http or https URL." }),
    })
    .superRefine((draft, ctx) => {
      if (!isLoopbackUrl(draft.url.trim())) {
        return
      }
      if (!window.electron) {
        ctx.addIssue({
          code: 'custom',
          message: 'A server on your computer runs only in the desktop app.',
          path: ['url'],
        })
      }
      if (parseHeaders(draft.headers).length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'A server on this computer takes no headers.',
          path: ['headers'],
        })
      }
    }, whenValid)
)

const addServer = async (draft: Draft) => {
  const name = draft.name.trim()
  const url = draft.url.trim()
  const { electron } = window
  if (electron && isLoopbackUrl(url)) {
    return {
      authorizationUrl: null,
      id: await electron.mcpServers.add({ name, url }),
    }
  }
  return orpc.account.mcpServers.add.call({
    headers: parseHeaders(draft.headers),
    name,
    url,
  })
}

export const AddMcpServerForm = ({
  onAdded,
}: {
  onAdded: (id: string, authorizationUrl: string | null) => void
}) => {
  const { error, isPending, mutate } = useMutation({
    meta: { event: 'mcp_server_added' },
    mutationFn: addServer,
    onSuccess: async ({ authorizationUrl, id }) => {
      await refreshMcpServers()
      onAdded(id, authorizationUrl)
    },
  })
  const form = useAppForm({
    defaultValues: { headers: '', name: '', url: '' } satisfies Draft,
    onSubmit: ({ value }) => {
      mutate(value)
    },
    validators: { onChange: draftSchema, onMount: draftSchema },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add MCP server</DialogTitle>
        <DialogDescription>
          Its tools reach the chat, and each call waits for your Run. A public
          HTTPS server runs through Tamery and may ask you to sign in. One on
          this computer, such as Paper Desktop, runs in the desktop app and
          stays on this computer.
        </DialogDescription>
      </DialogHeader>
      <Form form={form} id={FORM_ID}>
        <div className="flex flex-col gap-4">
          <form.AppField name="name">
            {(field) => (
              <field.Field>
                <field.Label>Name</field.Label>
                <field.Input
                  autoFocus
                  autoComplete="off"
                  data-mask
                  placeholder="Jira"
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="url">
            {(field) => (
              <field.Field>
                <field.Label>URL</field.Label>
                <field.Input
                  autoComplete="off"
                  data-mask
                  placeholder="https://mcp.atlassian.com/v2/mcp"
                  spellCheck={false}
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="headers">
            {(field) => (
              <field.Field>
                <field.Label>Headers (optional)</field.Label>
                <field.Textarea
                  autoComplete="off"
                  data-mask
                  placeholder="Authorization: Bearer …"
                  spellCheck={false}
                />
                <FieldDescription>
                  One per line, for a public server that takes a token instead
                  of a sign-in. Stored encrypted and never shown again.
                </FieldDescription>
              </field.Field>
            )}
          </form.AppField>
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="wrap-anywhere">
                {error.message}
              </AlertDescription>
            </Alert>
          )}
        </div>
      </Form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" form={FORM_ID} disabled={isPending}>
          <LoadingContent loading={isPending}>Add</LoadingContent>
        </Button>
      </DialogFooter>
    </>
  )
}
