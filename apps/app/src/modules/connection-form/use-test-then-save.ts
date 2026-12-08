import { connectionParts } from '@tamery/connection/connection-parts'
import type { GuessFormat } from '@tamery/connection/guess'
import { describeConnectionString } from '@tamery/connection/utils'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { getDialect } from '@tamery/shared/enums/connection-type'
import type { SyncType } from '@tamery/shared/enums/sync-type'
import { toError } from '@tamery/shared/utils'
import { useMutation } from '@tanstack/react-query'
import { Effect, Result } from 'effect'
import { useRef } from 'react'
import { toast } from 'sonner'

import { fetchingConfig } from '~/core/connection/fetching-config'
import type { ConnectionDetails } from '~/core/connection/save'
import { testConnectionQuery } from '~/core/queries/connection/test'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import { getMachineRouteById } from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'
import { generateRandomName } from '~/utils/faker'

import type { ConnectionForm, ConnectionFormValues } from './connection-form'
import { getFoundDatabase, getParts } from './connection-form'
import type { FormMode } from './form-mode'

export type OnSave = (
  connection: ConnectionDetails,
  created: {
    origin: GuessFormat | undefined
    syncType: SyncType
    testFailed: boolean
  }
) => Promise<unknown>

export const useTestThenSave = (mode: FormMode, onSave: OnSave) => {
  const test = useMutation({
    meta: { event: 'connection_tested' },
    mutationFn: (params: {
      connectionString: string
      dialect: Dialect
      runsOn: RunsOn
    }) => runtime.runPromise(testConnectionQuery.run(params)),
  })
  const inFlight = useRef<Promise<Result.Result<unknown, unknown>>>(null)

  const getDraft = (values: ConnectionFormValues) => {
    const editing = mode.kind === 'edit' ? mode : null
    const connectionString = Result.try(() =>
      connectionParts.format(getParts(values), editing?.missingSecrets ?? [])
    ).pipe(Result.getOrNull)
    const described = connectionString
      ? Result.try(() => describeConnectionString(connectionString)).pipe(
          Result.getOrNull
        )
      : null
    if (!connectionString || !described) {
      return {
        canSend: false as const,
        connectionString: null,
        reason: null,
        testStatus: 'idle' as const,
      }
    }
    const { canSend, reason } = fetchingConfig(
      {
        isPasswordExists:
          described.isPasswordPopulated || !!editing?.passwordElsewhere,
        syncType: values.syncType,
      },
      {
        runsOn: values.runsOn,
        machine: getMachineRouteById(values.runsOn),
        connectionString: editing
          ? described
          : { ...described, missingSecrets: [] },
        draft: true,
      }
    )
    const tested =
      test.variables?.connectionString === connectionString &&
      test.variables.dialect === getDialect(values.type) &&
      test.variables.runsOn === values.runsOn
    return {
      canSend,
      connectionString,
      reason,
      testStatus: tested ? test.status : 'idle',
    }
  }

  const runTest = (values: ConnectionFormValues) => {
    const { canSend, connectionString } = getDraft(values)
    if (!canSend) {
      return null
    }
    inFlight.current = Effect.runPromise(
      Effect.tryPromise(() =>
        test.mutateAsync({
          connectionString,
          dialect: getDialect(values.type),
          runsOn: values.runsOn,
        })
      ).pipe(Effect.result)
    )
    return inFlight.current
  }

  const save = async (
    form: ConnectionForm,
    origin: GuessFormat | undefined
  ): Promise<void> => {
    const draft = getDraft(form.state.values)
    if (
      draft.canSend &&
      (draft.testStatus === 'idle' || draft.testStatus === 'pending')
    ) {
      const result = await (draft.testStatus === 'pending'
        ? inFlight.current
        : runTest(form.state.values))
      if (result && Result.isFailure(result)) {
        return
      }
      if (
        getDraft(form.state.values).connectionString !== draft.connectionString
      ) {
        return save(form, origin)
      }
    }
    const { values } = form.state
    const { connectionString } = draft
    const saved = await Effect.runPromise(
      Effect.tryPromise(() => {
        if (!connectionString) {
          throw new Error("The host isn't a valid address.")
        }
        return onSave(
          {
            color: values.color,
            connectionString,
            foundConnectionString: getFoundDatabase(values)?.connectionString,
            label: values.label.trim() || null,
            name: values.name.trim() || generateRandomName(),
            provider: values.provider,
            runsOn: values.runsOn,
            type: values.type,
          },
          {
            origin,
            syncType: values.syncType,
            testFailed: draft.testStatus === 'error',
          }
        )
      }).pipe(Effect.result)
    )
    if (Result.isFailure(saved)) {
      toast.error("Couldn't save the connection", {
        description: toError(saved.failure.cause).message,
      })
    }
  }

  return { getDraft, runTest, save, testError: test.error }
}
