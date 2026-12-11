import { SecurityBlockIcon, Shield01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  SettingsDisclosure,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { queryClient } from '~/core/api/query-client'
import { authClient } from '~/core/auth/auth'

import { BackupCodesDialog } from './backup-codes-dialog'
import { ConfirmAction } from './confirm-action'
import { twoFactorMethodsQuery } from './two-factor-methods'

export const MoreOptions = () => {
  const [codesOpen, setCodesOpen] = useState(false)

  const {
    mutate: regenerate,
    isPending: isRegenerating,
    data: regenerated,
  } = useMutation({
    meta: { event: 'backup_codes_regenerated' },
    mutationFn: () =>
      authClient.twoFactor.generateBackupCodes({
        fetchOptions: { throw: true },
      }),
    mutationKey: ['auth', 'regenerate-backup-codes'],
    onSuccess: () => setCodesOpen(true),
  })

  const { mutate: disable, isPending: isDisabling } = useMutation({
    meta: { event: 'two_factor_disabled' },
    mutationFn: () =>
      authClient.twoFactor.disable({ fetchOptions: { throw: true } }),
    mutationKey: ['auth', 'disable-two-factor'],
    onSuccess: async () => {
      toast.success('2FA disabled')
      await queryClient.invalidateQueries({
        queryKey: twoFactorMethodsQuery.queryKey,
      })
    },
  })

  return (
    <>
      <BackupCodesDialog
        codes={regenerated?.backupCodes ?? []}
        open={codesOpen}
        onOpenChange={setCodesOpen}
      />
      <SettingsDisclosure title="More options">
        <SettingsRow
          icon={
            <HugeiconsIcon
              icon={Shield01Icon}
              strokeWidth={2}
              className="size-4"
            />
          }
          title="Backup codes"
          description="Single-use codes in case you lose your authenticator app."
        >
          <ConfirmAction
            action="Regenerate"
            title="Regenerate backup codes?"
            description="Your current backup codes stop working."
            isPending={isRegenerating}
            onConfirm={(close) => regenerate(undefined, { onSuccess: close })}
          />
        </SettingsRow>
        <SettingsRow
          icon={
            <HugeiconsIcon
              icon={SecurityBlockIcon}
              strokeWidth={2}
              className="size-4"
            />
          }
          title="Disable two-factor authentication"
          description="Stops asking for a second factor at sign-in. Your backup codes stop working."
        >
          <ConfirmAction
            action="Disable"
            title="Disable two-factor authentication?"
            description="Sign-in will no longer ask for a second factor, and your backup codes stop working."
            isPending={isDisabling}
            onConfirm={(close) => disable(undefined, { onSuccess: close })}
          />
        </SettingsRow>
      </SettingsDisclosure>
    </>
  )
}
