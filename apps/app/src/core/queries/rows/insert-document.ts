import { parseInsertOne } from '@tamery/mongo/parse'
import { unsupported } from '@tamery/shared/unsupported'

import { createQuery } from '~/core/runtime/query'

const DOCUMENT = 'Insert document'

// oxlint-disable-next-line tamery/no-comments
// The executor's shell parser evaluates the user's text as BSON, so ObjectId("…") inserts as itself; binding it through the sampled columns would retype or drop unsampled fields.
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
        // oxlint-disable-next-line tamery/no-comments
        // The statement runs as a script: parseInsertOne refuses anything but this one insertOne, so a crafted document chains no extra calls.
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
