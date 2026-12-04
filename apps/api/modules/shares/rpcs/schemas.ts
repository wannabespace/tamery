import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { FILTER_OPERATORS, SQL_FILTER } from '@tamery/shared/filters'
import { jsonEncoded } from '@tamery/shared/rpc'
import { ShareViewFields } from '@tamery/shared/share'
import { Schema } from 'effect'

export const ShareFields = {
  createdAt: Schema.Date,
  description: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  failingSince: Schema.NullOr(Schema.Date),
  id: Schema.String,
  maxRows: Schema.Number,
  name: Schema.String,
  refresh: Schema.Enum(ShareRefresh),
  schema: Schema.String,
  table: Schema.String,
  updatedAt: Schema.Date,
  view: Schema.Struct({
    columnTypes: ShareViewFields.columnTypes,
    columns: ShareViewFields.columns,
    filters: Schema.mutable(
      Schema.Array(
        Schema.Struct({
          column: Schema.String,
          disabled: Schema.optionalKey(Schema.Boolean),
          path: Schema.optionalKey(
            Schema.mutable(
              Schema.Array(Schema.Union([Schema.String, Schema.Number]))
            )
          ),
          ref: Schema.Struct({
            hasValue: Schema.optionalKey(Schema.Boolean),
            isArray: Schema.optionalKey(Schema.Boolean),
            label: Schema.String,
            operator: Schema.Literals([
              ...FILTER_OPERATORS,
              SQL_FILTER.operator,
            ]),
            symbol: Schema.String,
          }),
          values: jsonEncoded(Schema.mutable(Schema.Array(Schema.Unknown))),
          via: Schema.optionalKey(
            Schema.Struct({
              key: Schema.String,
              schema: Schema.String,
              table: Schema.String,
              target: Schema.String,
            })
          ),
        })
      )
    ),
    orderBy: ShareViewFields.orderBy,
  }),
}
