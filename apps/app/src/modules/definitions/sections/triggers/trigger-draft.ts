import type { Dialect } from '@tamery/shared/enums/connection-type'
import { uppercaseFirst } from '@tamery/shared/utils'
import { z } from 'zod'

import { getCapabilities } from '~/core/catalog/capabilities'
import { submittedName } from '~/core/catalog/engine-name'
import type { triggersType } from '~/core/queries/triggers/list'
import type {
  TriggerEvent,
  TriggerOrientation,
  TriggerShape,
  TriggerTiming,
} from '~/core/queries/triggers/shape'
import {
  TRIGGER_EVENTS,
  TRIGGER_TIMINGS,
  triggerBodyTemplates,
} from '~/core/queries/triggers/shape'
import { whenValid } from '~/utils/form'

export type TriggerItem = z.infer<typeof triggersType>

export const sentenceCase = (value: string) =>
  uppercaseFirst(value.toLowerCase())

export interface TriggerDraft {
  body: string
  events: TriggerEvent[]
  functionName: string
  functionSchema: string
  name: string
  orientation: TriggerOrientation
  schema: string
  table: string
  timing: TriggerTiming
}

const getTriggerSchema = (usesBody: boolean) =>
  z.custom<TriggerDraft>().and(
    z
      .object({
        body: z.string(),
        events: z
          .array(z.string())
          .min(1, { error: 'Pick at least one event.' }),
        functionName: z.string(),
        name: z.string().regex(/\S/u, { error: 'Give the trigger a name.' }),
        table: z.string().regex(/\S/u, { error: 'Pick the table to watch.' }),
      })
      .superRefine((draft, ctx) => {
        if (usesBody && !/\S/u.test(draft.body)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Write what the trigger runs.',
            path: ['body'],
          })
        }
        if (!usesBody && draft.functionName === '') {
          ctx.addIssue({
            code: 'custom',
            message: 'Pick the function to run.',
            path: ['functionName'],
          })
        }
      }, whenValid)
  )

export const triggerSchemas = {
  body: getTriggerSchema(true),
  function: getTriggerSchema(false),
}

export const getDraft = (
  item: TriggerItem | null,
  pageSchema: string,
  dialect: Dialect
): TriggerDraft => {
  const { orientations, timings } = getCapabilities(dialect).triggers

  return {
    body: item?.body || triggerBodyTemplates[dialect] || '',
    events: item
      ? TRIGGER_EVENTS.filter((event) => item.event.includes(event))
      : ['INSERT'],
    functionName: item?.functionName ?? '',
    functionSchema: item?.functionSchema ?? '',
    name: item?.name ?? '',
    orientation: item?.orientation ?? orientations[0] ?? 'ROW',
    schema: item?.schema ?? pageSchema,
    table: item?.table ?? '',
    timing:
      TRIGGER_TIMINGS.find((timing) => timing === item?.timing) ??
      timings[0] ??
      'AFTER',
  }
}

export const formEditable = (item: TriggerItem, body: boolean) =>
  !item.custom && (!body || !!item.body)

export const getShape = (
  draft: TriggerDraft,
  dialect: Dialect,
  item: TriggerItem | null
): TriggerShape => ({
  body: draft.body,
  events: draft.events,
  functionName: draft.functionName,
  functionSchema: draft.functionSchema || draft.schema,
  name: submittedName(dialect, draft.name, item),
  orientation: draft.orientation,
  timing: draft.timing,
})
