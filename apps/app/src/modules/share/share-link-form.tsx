import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ShareRefresh,
  shareRefreshLabels,
} from '@tamery/shared/enums/share-refresh'
import type { ShareSaveInput, ShareView } from '@tamery/shared/share'
import {
  NEW_SHARE,
  SHARE_MAX_ROWS,
  SHARE_PASSWORD_MIN_LENGTH,
  SHARE_ROW_LIMITS,
} from '@tamery/shared/share'
import { objectEntries } from '@tamery/shared/utils'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { MotionCollapse } from '@tamery/ui/components/collapse.motion'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@tamery/ui/components/combobox'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { DialogClose, DialogFooter } from '@tamery/ui/components/dialog'
import { FieldDescription } from '@tamery/ui/components/field'
import { Switch } from '@tamery/ui/components/switch'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { copy } from '@tamery/ui/utils/copy'
import type { QueryKey } from '@tanstack/react-query'
import { useMutation } from '@tanstack/react-query'
import { isFuture } from 'date-fns'
import { Effect } from 'effect'
import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

import { OptionField } from '~/components/option-field'
import { catchProxyUnreachable, ProxyClient } from '~/core/api/proxy-client'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { sharesUrl, shareUrl } from '~/core/api/urls'
import { useConnectionContext } from '~/core/connection/route'
import { runtime } from '~/core/runtime/runtime'
import { checkOrUpgrade } from '~/core/user/permissions'
import { whenValid } from '~/utils/form'
import { plural } from '~/utils/plural'

import type { Expiry } from './share-expiry'
import { getExpiresAt, getExpiryItems } from './share-expiry'
import type { Share } from './shares-query'
import { sharesQueryOptions } from './shares-query'
import { sameShareView } from './use-table-share'

const REFRESH_ITEMS = objectEntries(shareRefreshLabels).map(
  ([value, label]) => ({ label, value })
)

const ROW_LIMIT_PRESETS: readonly number[] = SHARE_ROW_LIMITS

const rowsLabel = (value: number) => `${value.toLocaleString()} rows`

const formDefaults = (
  share: Share | null,
  table: string,
  canShareFilters: boolean
) => ({
  description: share?.description ?? '',
  expires: (share?.expiresAt ? 'current' : 'never') as Expiry,
  includeFilters: canShareFilters && (!share || share.view.filters.length > 0),
  maxRows: String(share?.maxRows ?? SHARE_MAX_ROWS),
  name: share?.name ?? table,
  password: '',
  protect: share?.hasPassword ?? false,
  refresh: share?.refresh ?? ShareRefresh.Minute,
})

export const ShareLinkForm = ({
  onCreated,
  saveKey,
  saving,
  share,
  view,
}: {
  onCreated: (id: string) => void
  saveKey: QueryKey
  saving: boolean
  share: Share | null
  view: ShareView
}) => {
  const { connectionResource, dialect } = useConnectionContext()
  const { filters } = view
  const canShareFilters = !filters.some(
    (filter) => filter.ref.operator === 'sql'
  )
  const [rowsQuery, setRowsQuery] = useState('')
  const typedRows = Number(rowsQuery.trim())
  const canAddRows =
    /^\d+$/u.test(rowsQuery.trim()) &&
    typedRows >= 1 &&
    typedRows <= SHARE_MAX_ROWS &&
    !ROW_LIMIT_PRESETS.includes(typedRows)

  const save = useMutation({
    meta: { event: share ? 'share_updated' : 'share_created' },
    mutationFn: async (values: typeof form.state.values) => {
      const shared = {
        ...view,
        // WARN(cast): `CheckShare` below refuses an SQL filter before `SaveShare` runs.
        filters: (values.includeFilters
          ? filters
          : []) as ShareSaveInput['filters'],
      }
      await runtime.runPromise(
        catchProxyUnreachable(
          Effect.andThen(ProxyClient, (proxy) =>
            proxy.CheckShare({
              ...shared,
              dialect,
              resourceId: connectionResource.id,
            })
          )
        )
      )
      const password = values.protect ? values.password : null
      return rpc.SaveShare.call({
        ...shared,
        connectionResourceId: connectionResource.id,
        id: share?.id ?? NEW_SHARE,
        description: values.description.trim() || null,
        expiresAt: getExpiresAt(values.expires, share?.expiresAt ?? null),
        maxRows: Number(values.maxRows),
        name: values.name.trim(),
        refresh: values.refresh,
        password:
          password === '' ? { kind: 'keep' } : { kind: 'set', password },
      })
    },
    mutationKey: saveKey,
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: sharesQueryOptions.queryKey,
      })
      if (share) {
        toast.success('Share updated')
      } else if (saved) {
        copy(shareUrl(saved.id), 'Link copied')
        onCreated(saved.id)
      }
    },
  })

  const form = useAppForm({
    defaultValues: formDefaults(share, view.table, canShareFilters),
    onSubmit: ({ value }) => {
      const count = (
        queryClient.getQueryData(sharesQueryOptions.queryKey) ?? []
      ).filter(
        ({ expiresAt }) => expiresAt === null || isFuture(expiresAt)
      ).length
      if (share || checkOrUpgrade('share.create', { count })) {
        save.mutate(value)
      }
    },
    validators: {
      onChange: z.custom<ReturnType<typeof formDefaults>>().and(
        z
          .object({
            name: z.string().regex(/\S/u, { error: 'Give the share a name.' }),
            password: z.string(),
            protect: z.boolean(),
          })
          .superRefine(({ password, protect }, ctx) => {
            if (
              !protect ||
              password.length >= SHARE_PASSWORD_MIN_LENGTH ||
              (password === '' && share?.hasPassword)
            ) {
              return
            }
            ctx.addIssue({
              code: 'custom',
              message:
                password === ''
                  ? 'Enter a password.'
                  : `Use at least ${SHARE_PASSWORD_MIN_LENGTH} characters.`,
              path: ['password'],
            })
          }, whenValid)
      ),
    },
  })

  return (
    <Form form={form}>
      <div className="flex flex-col gap-3">
        <form.AppField name="name">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input autoFocus={!share} autoComplete="off" data-mask />
            </field.Field>
          )}
        </form.AppField>
        <form.AppField name="description">
          {(field) => (
            <field.Field>
              <field.Label>Description</field.Label>
              <field.Textarea placeholder="Optional" rows={2} data-mask />
            </field.Field>
          )}
        </form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="refresh">
            {(field) => (
              <field.Field>
                <field.Label>Refresh</field.Label>
                <field.Select items={REFRESH_ITEMS} />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="expires">
            {(field) => (
              <field.Field>
                <field.Label>Expires</field.Label>
                <field.Select
                  items={getExpiryItems(share?.expiresAt ?? null)}
                />
              </field.Field>
            )}
          </form.AppField>
        </div>
        <form.AppField name="maxRows">
          {(field) => {
            const trimmed = rowsQuery.trim()
            const items = [
              ...new Set([
                ...ROW_LIMIT_PRESETS.map(String),
                ...(ROW_LIMIT_PRESETS.includes(Number(field.state.value))
                  ? []
                  : [field.state.value]),
                ...(canAddRows ? [trimmed] : []),
              ]),
            ]
            return (
              <field.Field>
                <field.Label>Max rows</field.Label>
                <Combobox
                  items={items}
                  value={field.state.value}
                  onValueChange={(next) =>
                    next !== null && field.handleChange(next)
                  }
                  inputValue={rowsQuery}
                  onInputValueChange={setRowsQuery}
                  onOpenChangeComplete={(open) => !open && setRowsQuery('')}
                  autoHighlight
                >
                  <ComboboxTrigger id={field.name}>
                    <ComboboxValue>
                      {(value: string) => rowsLabel(Number(value))}
                    </ComboboxValue>
                  </ComboboxTrigger>
                  <ComboboxContent>
                    <ComboboxInput
                      showTrigger={false}
                      placeholder="Enter a number…"
                      inputMode="numeric"
                      autoComplete="off"
                    />
                    <ComboboxList>
                      {(item: string) => (
                        <ComboboxItem key={item} value={item}>
                          {canAddRows && item === trimmed
                            ? `Use ${rowsLabel(Number(item))}`
                            : rowsLabel(Number(item))}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                    <ComboboxEmpty>
                      {`Up to ${rowsLabel(SHARE_MAX_ROWS)}.`}
                    </ComboboxEmpty>
                  </ComboboxContent>
                </Combobox>
                <FieldDescription>
                  The most rows viewers can scroll through.
                </FieldDescription>
              </field.Field>
            )
          }}
        </form.AppField>
        {filters.length > 0 && (
          <form.AppField name="includeFilters">
            {(field) => (
              <OptionField
                htmlFor={field.name}
                title="Apply the table’s filters"
                description={
                  canShareFilters
                    ? `Viewers see only the rows the ${plural(filters.length, 'filter')} let through.`
                    : 'A SQL filter can’t be shared. Remove it to share the filters.'
                }
              >
                <Switch
                  id={field.name}
                  size="sm"
                  disabled={!canShareFilters}
                  checked={field.state.value}
                  onCheckedChange={field.handleChange}
                />
              </OptionField>
            )}
          </form.AppField>
        )}
        <form.AppField name="protect">
          {(field) => (
            <OptionField
              htmlFor={field.name}
              title="Require a password"
              description="Viewers enter it once to open the link."
            >
              <Switch
                id={field.name}
                size="sm"
                checked={field.state.value}
                onCheckedChange={field.handleChange}
              />
            </OptionField>
          )}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.protect}>
          {(protect) => (
            <AnimatePresence initial={false}>
              {protect && (
                <MotionCollapse key="share-password">
                  <form.AppField name="password">
                    {(field) => (
                      <field.Field>
                        <field.Label>Password</field.Label>
                        <field.PasswordInput
                          autoComplete="new-password"
                          placeholder={
                            share?.hasPassword ? 'Unchanged' : undefined
                          }
                        />
                      </field.Field>
                    )}
                  </form.AppField>
                </MotionCollapse>
              )}
            </AnimatePresence>
          )}
        </form.Subscribe>
        {share && (
          <form.Subscribe selector={(state) => state.values.includeFilters}>
            {(includeFilters) =>
              !sameShareView(share.view, {
                ...view,
                filters: includeFilters ? filters : [],
              }) && (
                <p className="text-muted-foreground text-xs">
                  This link was saved with other columns, filters or sort.
                  Saving moves it to what the table shows now.
                </p>
              )
            }
          </form.Subscribe>
        )}
        <p className="text-muted-foreground text-xs">
          {`Anyone with the link sees the ${plural(view.columns.length, 'column')} the table shows, in its order. Tamery’s servers read the rows from your database each time the link refreshes; viewers can scroll and open any cell to read it, never sort or edit.`}
        </p>
        {save.error && (
          <Alert variant="error">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
            <AlertDescription data-mask className="wrap-break-word">
              {save.error.message}
            </AlertDescription>
          </Alert>
        )}
      </div>
      <DialogFooter className="sm:justify-between">
        <Button
          variant="link-muted"
          onClick={() => window.open(sharesUrl, '_blank')}
        >
          Manage shares
        </Button>
        <div className="flex gap-2">
          <DialogClose render={<Button type="button" variant="outline" />}>
            {share ? 'Close' : 'Cancel'}
          </DialogClose>
          <Button type="submit" disabled={saving}>
            <LoadingContent loading={saving}>
              {share ? 'Save changes' : 'Share'}
            </LoadingContent>
          </Button>
        </div>
      </DialogFooter>
    </Form>
  )
}
