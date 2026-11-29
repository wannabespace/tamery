import { MysqlQueryCompiler } from 'kysely'

// oxlint-disable-next-line tamery/no-comments
// ClickHouse reads `\` as an escape inside a backquoted name, so a trailing one would swallow the closing quote.
export class ClickhouseQueryCompiler extends MysqlQueryCompiler {
  protected override sanitizeIdentifier(identifier: string) {
    return super.sanitizeIdentifier(identifier.replaceAll('\\', '\\\\'))
  }
}
