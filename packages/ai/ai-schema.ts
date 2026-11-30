import { UNTRUSTED_DATA_NOTE } from '@tamery/shared/mcp'
import { Schema } from 'effect'

/** WARN: The AI SDK sends a schema's JSON Schema and validates through Standard Schema: a schema without both adapters fails at the call. */
export const toAiSchema = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S
) => Schema.toStandardJSONSchemaV1(Schema.toStandardSchemaV1(schema))

export const asDatabaseData = ({ output }: { output: unknown }) => ({
  type: 'text' as const,
  value: `${UNTRUSTED_DATA_NOTE}\n${JSON.stringify(output)}`,
})
