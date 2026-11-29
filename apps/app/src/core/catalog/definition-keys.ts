// WARN: The definitions tab parses these from the `open` search param: build every definition link's key here.
export const definitionKey = {
  index: (item: { name: string; table: string }) =>
    JSON.stringify([item.table, item.name]),
  policy: (item: { name: string; table: string }) =>
    JSON.stringify([item.table, item.name]),
  trigger: (item: {
    event: string
    name: string
    schema: string
    table: string
  }) => JSON.stringify([item.schema, item.table, item.name, item.event]),
}
