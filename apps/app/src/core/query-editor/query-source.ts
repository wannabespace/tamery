import type { QuerySource, TableRef } from '@tamery/monaco/query-language'
import {
  attachGhostTextEscape,
  attachSqlDiagnostics,
  bindQueryModel,
  EMPTY_CATALOG,
} from '@tamery/monaco/query-language'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import type {
  ConnectionType,
  Dialect,
} from '@tamery/shared/enums/connection-type'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { noop, toError } from '@tamery/shared/utils'
import {
  CASE_INSENSITIVE,
  COLUMNS_NOT_LOADED,
  dialects,
  findTableWithSchema,
} from '@tamery/sql'
import { matchQuery } from '@tanstack/react-query'
import { Effect, Predicate } from 'effect'
import type { editor } from 'monaco-editor'
import { createStore } from 'seitu'
import { toast } from 'sonner'

import type { ConnectionResource } from '~/core/connection/sync'
import { resourceEnumsQueryOptions } from '~/core/queries/enums/list'
import { resourceTableColumnsQueryOptions } from '~/core/queries/tables/columns'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'
import { schemaNotes } from '~/core/schema-notes/notes'
import { isCompletionLimitReached, usageQueryOptions } from '~/core/user/usage'
import { api } from '~/lib/api'
import { queryClient } from '~/lib/query-client'
import { runtime } from '~/lib/runtime'
import { appStore } from '~/store'

const completionRefusalStore = createStore({ paused: false, told: false })

const querySourceFor = (
  connectionResource: ConnectionResource,
  connectionType: ConnectionType,
  dialect: Dialect
): QuerySource => {
  const tablesOptions = resourceTablesAndSchemasQueryOptions({
    connectionResource,
  })
  const enumsOptions = resourceEnumsQueryOptions({ connectionResource })
  const catalog = () => {
    const tables = queryClient.getQueryData(tablesOptions.queryKey)
    const enums = queryClient.getQueryData(enumsOptions.queryKey)
    if (!tables) {
      return EMPTY_CATALOG
    }
    return {
      defaultSchema: tables.defaultSchema,
      enums: (enums ?? []).map(({ metadata, name, values }) => ({
        column: metadata?.column,
        name,
        table: metadata?.table,
        values,
      })),
      nameCase: isSqlDialect(dialect)
        ? dialects[dialect].nameCase
        : CASE_INSENSITIVE,
      schemas: tables.schemas.map((schema) => ({
        name: schema.name,
        tables: schema.tables.map((table) => ({
          columns:
            queryClient
              .getQueryData(
                resourceTableColumnsQueryOptions({
                  connectionResource,
                  schema: schema.name,
                  table: table.name,
                }).queryKey
              )
              ?.map((column) => ({
                comment: column.comment,
                name: column.id,
                nullable: column.isNullable,
                // WARN(engine): Postgres reports enum columns as `USER-DEFINED`; the label names the enum.
                type: column.typeLabel,
              })) ?? COLUMNS_NOT_LOADED,
          comment: table.comment,
          kind: table.type,
          name: table.name,
        })),
      })),
    }
  }
  const uncachedColumns = (refs: TableRef[]) => {
    const current = catalog()
    return refs.flatMap((ref) => {
      const found = findTableWithSchema(current, ref.name, ref.schema)
      return found?.table.columns === COLUMNS_NOT_LOADED
        ? [
            resourceTableColumnsQueryOptions({
              connectionResource,
              schema: found.schema,
              table: found.table.name,
            }),
          ]
        : []
    })
  }
  const loadMissing = async (refs: TableRef[]) => {
    await Promise.all([
      queryClient.query({ ...tablesOptions, staleTime: 'static' }),
      queryClient.query({ ...enumsOptions, staleTime: 'static' }),
    ])
    await Promise.all(
      uncachedColumns(refs).map((options) =>
        queryClient.query({ ...options, staleTime: 'static' })
      )
    )
  }
  return {
    catalog,
    complete: (input, signal) =>
      runtime.runPromise(
        schemaNotes.inContext(input.context, connectionResource.id).pipe(
          Effect.andThen((context) =>
            api.ai
              .completeQuery({ ...input, context, type: connectionType })
              .pipe(Effect.provideService(SilentFailures, true))
          ),
          Effect.tapError((failure) => {
            if (
              !Predicate.isTagged(failure, 'AiBudgetSpent') &&
              !Predicate.isTagged(failure, 'TooManyRequests')
            ) {
              return Effect.void
            }
            const { told } = completionRefusalStore.get()
            completionRefusalStore.set({ paused: true, told: true })
            if (told) {
              return Effect.void
            }
            return Effect.tryPromise(() =>
              queryClient.query({ ...usageQueryOptions, staleTime: 0 })
            ).pipe(
              Effect.orElseSucceed(() => null),
              Effect.andThen((usage) =>
                Effect.sync(() => {
                  if (!isCompletionLimitReached(usage)) {
                    toast.info(toError(failure).message, {
                      id: 'completion-refused',
                    })
                  }
                })
              )
            )
          })
        ),
        { signal }
      ),
    dialect,
    ghostTextEnabled: () =>
      appStore.get().isOnline &&
      !completionRefusalStore.get().paused &&
      !isCompletionLimitReached(
        queryClient.getQueryData(usageQueryOptions.queryKey) ?? null
      ),
    load: (refs) =>
      [tablesOptions, enumsOptions].every(
        (options) => queryClient.getQueryData(options.queryKey) !== undefined
      ) && uncachedColumns(refs).length === 0
        ? undefined
        : loadMissing(refs),
    onCatalogChange: (listener) =>
      queryClient.getQueryCache().subscribe((event) => {
        if (
          event.type === 'updated' &&
          matchQuery(
            { queryKey: ['connection-resource', connectionResource.id] },
            event.query
          )
        ) {
          listener()
        }
      }),
  }
}

export const attachQuerySource = (
  codeEditor: editor.IStandaloneCodeEditor,
  connectionResource: ConnectionResource,
  connectionType: ConnectionType,
  dialect: Dialect,
  { diagnostics = true }: { diagnostics?: boolean } = {}
) => {
  const source = querySourceFor(connectionResource, connectionType, dialect)
  const model = codeEditor.getModel()
  if (model) {
    bindQueryModel(model, source)
  }
  const detachDiagnostics = diagnostics
    ? attachSqlDiagnostics(codeEditor, source)
    : noop
  const detachEscape = attachGhostTextEscape(codeEditor)
  const focusListener = codeEditor.onDidFocusEditorText(() => {
    completionRefusalStore.set({ paused: false, told: false })
  })
  return () => {
    detachDiagnostics()
    detachEscape()
    focusListener.dispose()
  }
}
