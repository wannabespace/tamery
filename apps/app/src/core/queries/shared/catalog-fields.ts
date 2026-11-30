import { z } from 'zod'

export const nullableString = z.string().nullable()

export const nullableNumber = z.number().nullable()

export const nullableBoolean = z.boolean().nullable()

export const bitFlag = z.union([z.boolean(), z.literal([0, 1])])

export const nullableFlag = z.union([z.boolean(), z.number()]).nullable()
