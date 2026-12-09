import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation, useQuery } from '@tanstack/react-query'

import { bearerToken } from '~/core/auth/auth'
import { machine } from '~/core/runtime/machine/machine'
import { thisMachineQuery } from '~/core/runtime/machine/pairing'

import { MachineAddressDocs } from './machine-address-docs'

interface AddressDraft {
  text: string
  token: string | null
}

// WARN(contract): A draft saves only while the session that started it is still the signed-in one.
export const ThisComputerAddress = () => {
  const { data: status } = useQuery(thisMachineQuery)
  const saved = status?.publicUrl ?? ''
  const { error, isPending, mutate } = useMutation({
    meta: { event: 'machine_address_saved' },
    mutationFn: ({ text, token }: AddressDraft) =>
      machine.saveThisComputerAddress({
        draftToken: token,
        publicUrl: text.trim() || null,
      }),
  })

  const blank: AddressDraft = { text: saved, token: null }
  const form = useAppForm({
    defaultValues: blank,
    onSubmit: ({ formApi, value }) => {
      mutate(value)
      formApi.reset()
    },
  })

  if (status?.status !== 'on' && !status?.publicUrl) {
    return null
  }

  return (
    <SettingsRow
      title="Address for your other computers"
      description={
        error ? (
          <span className="text-destructive wrap-break-word">
            {error.message}
          </span>
        ) : (
          <>
            To run queries here from another computer, paste an address that
            reaches this one. <MachineAddressDocs />
          </>
        )
      }
    >
      <Form form={form}>
        <div className="flex items-center gap-2">
          <form.AppField
            name="text"
            listeners={{
              onChange: () =>
                form.setFieldValue(
                  'token',
                  (token) => token ?? bearerToken.get()
                ),
            }}
          >
            {(field) => (
              <field.Field className="w-56">
                <field.Input
                  data-mask
                  aria-label="Address for your other computers"
                  placeholder="https://mac.example.com"
                />
              </field.Field>
            )}
          </form.AppField>
          <form.Subscribe
            selector={(state) => state.values.text.trim() === saved}
          >
            {(unchanged) => (
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={isPending || unchanged}
              >
                <LoadingContent loading={isPending}>Save</LoadingContent>
              </Button>
            )}
          </form.Subscribe>
        </div>
      </Form>
    </SettingsRow>
  )
}
