import { UNTRUSTED_DATA_NOTE } from '@tamery/shared/ai/mcp'
import { Schema } from 'effect'

/** WARN(engine): The AI SDK sends the JSON Schema and validates through Standard Schema, so a schema missing either adapter fails at the call. */
export const toAiSchema = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S
) => Schema.toStandardJSONSchemaV1(Schema.toStandardSchemaV1(schema))

export const asDatabaseData = ({ output }: { output: unknown }) => ({
  type: 'text' as const,
  value: `${UNTRUSTED_DATA_NOTE}\n${JSON.stringify(output)}`,
})
