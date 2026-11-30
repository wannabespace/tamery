import { sameShape, uppercaseFirst } from '@tamery/shared/utils'
import { z } from 'zod'

import type {
  BlockOperation,
  PolicyPredicate,
} from '~/core/queries/policies/shape'
import {
  ALL_OPERATIONS,
  BLOCK_OPERATIONS,
  policyPredicate,
} from '~/core/queries/policies/shape'

import type { PolicyItem } from './policy-draft'

type SavedPredicate = NonNullable<PolicyItem['predicates']>[number]

interface PredicateDraft {
  arguments: string
  functionKey: string
  kind: PolicyPredicate['kind']
  operation: BlockOperation | 'ALL'
  tableKey: string
}

export interface PredicatePolicyDraft {
  name: string
  predicates: PredicateDraft[]
  schema: string
}

export const qualifiedKey = (schema: string, name: string) =>
  JSON.stringify([schema, name])

const qualifiedName = z.tuple([z.string(), z.string()])

export const qualifiedLabel = (key: string) =>
  qualifiedName.parse(JSON.parse(key)).join('.')

export const predicateKinds = ['FILTER', 'BLOCK'] as const
export const blockOperations = ['ALL', ...BLOCK_OPERATIONS] as const

export const operationLabel = (operation: BlockOperation | 'ALL') =>
  operation === 'ALL' ? 'Every write' : uppercaseFirst(operation.toLowerCase())

export const newPredicate: PredicateDraft = {
  arguments: '',
  functionKey: '',
  kind: 'FILTER',
  operation: 'ALL',
  tableKey: '',
}

const getPredicateDraft = (predicate: SavedPredicate): PredicateDraft => {
  const call = policyPredicate.parse(predicate.definition)

  return {
    arguments: call?.arguments ?? '',
    functionKey: call
      ? qualifiedKey(call.functionSchema, call.functionName)
      : '',
    kind: predicate.kind,
    operation: predicate.operation ?? 'ALL',
    tableKey: qualifiedKey(predicate.schema, predicate.table),
  }
}

export const getPredicatePolicyDraft = (
  item: PolicyItem | null,
  pageSchema: string
): PredicatePolicyDraft => ({
  name: item?.name ?? '',
  predicates: item?.predicates?.map(getPredicateDraft) ?? [newPredicate],
  schema: item?.schema ?? pageSchema,
})

export const getPredicate = (draft: PredicateDraft): PolicyPredicate => {
  const [functionSchema, functionName] = qualifiedName.parse(
    JSON.parse(draft.functionKey)
  )
  const [schema, table] = qualifiedName.parse(JSON.parse(draft.tableKey))

  return {
    arguments: draft.arguments.trim(),
    functionName,
    functionSchema,
    kind: draft.kind,
    operation:
      draft.kind === 'BLOCK' && draft.operation !== 'ALL'
        ? draft.operation
        : ALL_OPERATIONS,
    schema,
    table,
  }
}

export const getPredicatePlan = (
  item: PolicyItem,
  draft: PredicatePolicyDraft
) => {
  const before = getPredicatePolicyDraft(item, item.schema).predicates.map(
    getPredicate
  )
  const after = draft.predicates.map(getPredicate)
  const name = draft.name.trim()

  return {
    added: after.filter((next) => !before.some((old) => sameShape(old, next))),
    dropped: before.filter(
      (old) => !after.some((next) => sameShape(old, next))
    ),
    newName: name === item.name ? null : name,
  }
}

export const predicatePolicySchema = z.custom<PredicatePolicyDraft>().and(
  z.object({
    name: z.string().regex(/\S/u, { error: 'Give the policy a name.' }),
    predicates: z
      .object({
        functionKey: z
          .string()
          .regex(/\S/u, { error: 'Pick the predicate function.' }),
        tableKey: z
          .string()
          .regex(/\S/u, { error: 'Pick the table to protect.' }),
      })
      .array(),
  })
)
