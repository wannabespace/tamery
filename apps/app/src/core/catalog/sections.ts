import { z } from 'zod'

export const definitionsSectionType = z.enum([
  'enums',
  'constraints',
  'indexes',
  'policies',
  'privileges',
  'triggers',
  'functions',
])

export type DefinitionsSection = z.infer<typeof definitionsSectionType>
