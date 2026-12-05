import { parseInsertOne } from '@tamery/mongo/parse'
import { unsupported } from '@tamery/shared/utils/unsupported'

import { createQuery } from '~/core/runtime/query'

const DOCUMENT = 'Insert document'

// WARN(engine): The shell parser evaluates the text as BSON, so ObjectId("…") stays itself; binding through sampled columns would retype or drop unsampled fields.
export const insertDocumentQuery = ({
  document,
  table,
}: {
  document: string
  table: string
}) => {
  const statement = `db.getCollection(${JSON.stringify(table)}).insertOne(${document})`
  return createQuery({
    query: {
      clickhouse: unsupported(DOCUMENT),
      duckdb: unsupported(DOCUMENT),
      mongodb: (db) => {
        // WARN(security): Runs as a script: parseInsertOne must refuse anything but this one insertOne, or a crafted document chains calls.
        parseInsertOne(statement, table)
        return db.run(statement)
      },
      mssql: unsupported(DOCUMENT),
      mysql: unsupported(DOCUMENT),
      oracle: unsupported(DOCUMENT),
      postgres: unsupported(DOCUMENT),
      sqlite: unsupported(DOCUMENT),
    },
  })
}
