import { Option, Schema } from 'effect'
import Storage from 'expo-sqlite/kv-store'
import { createStore } from 'seitu'

export const persistedStore = <S extends Schema.Codec<unknown>>(
  key: string,
  schema: S,
  fallback: S['Type']
) => {
  const decode = Schema.decodeUnknownOption(Schema.fromJsonString(schema))
  const raw = Storage.getItemSync(key)
  const store = createStore<S['Type']>(
    raw === null ? fallback : Option.getOrElse(decode(raw), () => fallback)
  )
  store.subscribe((value) => Storage.setItemSync(key, JSON.stringify(value)))
  return store
}
