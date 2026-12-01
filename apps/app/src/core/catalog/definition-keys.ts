// WARN(contract): The definitions tab parses these from the `open` search param, so every definition link builds its key here.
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
