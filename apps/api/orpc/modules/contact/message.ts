import { z } from 'zod'

export const message = z.string().min(1).max(4000)
