import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'

import { rpc } from '~/core/api/rpc'
import { authClient } from '~/core/auth/auth'

import { ConfirmAction } from './confirm-action'

const schema = z
  .custom<{ email: string }>()
  .and(
    z.object({ email: z.string().regex(/\S/u, { error: 'Enter an email.' }) })
  )

export const TeamSeats = ({
  assignableSeats,
  isChangingSeats,
  isOpeningPortal,
  isTrial,
  onChangeSeats,
  seats,
}: {
  assignableSeats: number
  isChangingSeats: boolean
  isOpeningPortal: boolean
  isTrial: boolean
  onChangeSeats: () => void
  seats: number
}) => {
  const { data: session } = authClient.useSession()
  const {
    data: assigned,
    isError,
    refetch,
  } = useQuery(
    rpc.ListSeats.queryOptions({
      refetchOnWindowFocus: 'always',
      staleTime: 0,
      throwOnError: false,
    })
  )
  const { mutate: assign, isPending: isAssigning } = useMutation(
    rpc.AddSeat.mutationOptions({
      meta: { event: 'team_seat_assigned' },
      onSettled: () => refetch(),
      onSuccess: ({ alreadyAssigned, emailed }) => {
        form.reset()
        if (alreadyAssigned) {
          toast.info('This email already has a seat')
        } else if (emailed) {
          toast.success('Seat assigned')
        } else {
          toast.warning(
            "Seat assigned, but the email didn't go out. Ask them to sign in with this address."
          )
        }
      },
    })
  )
  const {
    mutate: remove,
    isPending: isRemoving,
    variables: removing,
  } = useMutation(
    rpc.RemoveSeat.mutationOptions({
      meta: { event: 'team_seat_removed' },
      onSettled: () => refetch(),
    })
  )
  const form = useAppForm({
    defaultValues: { email: '' },
    onSubmit: ({ value }) => assign({ email: value.email.trim() }),
    validators: { onChange: schema, onMount: schema },
  })

  if (isError && !assigned) {
    return (
      <SettingsGroup title="Seats">
        <SettingsRow title="Seats didn't load">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </SettingsRow>
      </SettingsGroup>
    )
  }

  if (!assigned) {
    return null
  }

  return (
    <SettingsGroup title="Seats">
      <SettingsRow
        title={`${assigned.length + 1} of ${seats} used`}
        description={
          isTrial
            ? 'During the trial you can give one seat. The rest open once your plan is paid.'
            : 'If you lower the count, the people you added last lose their seats.'
        }
      >
        <Button
          variant="outline"
          size="sm"
          disabled={isOpeningPortal}
          onClick={onChangeSeats}
        >
          <LoadingContent loading={isChangingSeats}>
            Change seats
          </LoadingContent>
        </Button>
      </SettingsRow>
      <SettingsRow title={<span data-mask>{session?.user.email}</span>}>
        <span className="text-muted-foreground text-xs">You</span>
      </SettingsRow>
      {assigned.map((seat) => (
        <SettingsRow key={seat.id} title={<span data-mask>{seat.email}</span>}>
          <ConfirmAction
            action="Remove"
            title={<span data-mask>Remove {seat.email}?</span>}
            description="They lose the Pro features this Team gives them right away."
            isPending={isRemoving && removing?.id === seat.id}
            onConfirm={(close) => remove({ id: seat.id }, { onSuccess: close })}
          />
        </SettingsRow>
      ))}
      {assigned.length < assignableSeats && (
        <SettingsRow
          title="Assign a seat"
          description="They get an email and sign in with this address."
        >
          <Form form={form}>
            <div className="flex items-center gap-2">
              <form.AppField name="email">
                {(field) => (
                  <field.Field>
                    <field.Input
                      type="email"
                      aria-label="Email"
                      placeholder="Email"
                      data-mask
                    />
                  </field.Field>
                )}
              </form.AppField>
              <Button type="submit" disabled={isAssigning}>
                <LoadingContent loading={isAssigning}>Assign</LoadingContent>
              </Button>
            </div>
          </Form>
        </SettingsRow>
      )}
    </SettingsGroup>
  )
}
