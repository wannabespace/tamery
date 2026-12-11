import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import process from 'node:process'

import { decrypt, encrypt } from '@tamery/shared/crypto/node'
import { LinkKey, machineLink } from '@tamery/shared/machine-link'
import { omit } from '@tamery/shared/utils'
import { Context, Effect, Layer, Ref, Result, Schema } from 'effect'

import { configFiles } from './config-files'
import {
  causedBy,
  KeychainRefused,
  MachineKeyLost,
  VaultUnreadable,
} from './errors'
import { Keychain } from './keychain'

const vaultAccount = Schema.Struct({
  email: Schema.String,
  id: Schema.String,
  token: Schema.String,
})

export type VaultAccount = typeof vaultAccount.Type

const vaultData = Schema.Struct({
  account: Schema.NullOr(vaultAccount),
  connections: Schema.Record(Schema.String, Schema.String),
})

type VaultData = typeof vaultData.Type

const decodeVaultFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(vaultData)
)

const decodeLinkKey = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ publicKey: LinkKey, secretKey: LinkKey })
  )
)

const EMPTY: VaultData = { account: null, connections: {} }

const readData = (key: string): VaultData =>
  fs.existsSync(configFiles.vault)
    ? decodeVaultFile(
        decrypt({
          encryptedText: fs.readFileSync(configFiles.vault, 'utf-8'),
          secret: key,
        })
      )
    : EMPTY

const make = Effect.gen(function* makeVault() {
  const keychain = yield* Keychain
  const providedKey = yield* Ref.make<string | null>(null)

  const readKey = Effect.gen(function* readKey() {
    const provided = yield* Ref.get(providedKey)
    if (provided !== null) {
      return { key: provided, keyInFile: false }
    }
    if (fs.existsSync(configFiles.key)) {
      return {
        key: fs.readFileSync(configFiles.key, 'utf-8'),
        keyInFile: true,
      }
    }
    // WARN(engine): Over SSH a keychain prompt opens on the remote screen where nobody can answer it, and an existing vault keeps its key where it was made.
    if (process.env.SSH_CONNECTION && !fs.existsSync(configFiles.vault)) {
      return { key: null, keyInFile: true }
    }
    const stored = yield* Effect.result(keychain.get)
    if (Result.isSuccess(stored)) {
      return { key: stored.success, keyInFile: false }
    }
    if (process.platform === 'linux' && !fs.existsSync(configFiles.vault)) {
      return { key: null, keyInFile: true }
    }
    return yield* new KeychainRefused()
  })

  const getKey = Effect.gen(function* getKey() {
    const stored = yield* readKey
    if (stored.key !== null) {
      return stored.key
    }
    if (fs.existsSync(configFiles.vault)) {
      return yield* new MachineKeyLost()
    }
    const key = randomBytes(32).toString('base64')
    if (stored.keyInFile) {
      configFiles.write(configFiles.key, key)
    } else {
      yield* keychain.set(key)
    }
    return key
  })

  /** WARN(race): Never cached, as `tamery login` and `tamery logout` replace key and file from another process while a machine runs. */
  const read = Effect.gen(function* read() {
    if (!fs.existsSync(configFiles.vault)) {
      return EMPTY
    }
    const key = yield* getKey
    return yield* Effect.try({
      catch: causedBy(VaultUnreadable),
      try: () => readData(key),
    })
  })

  /** WARN(race): Nothing yields between reading and writing, so two changes in this process never drop each other. */
  const change = Effect.fn(function* change(
    apply: (data: VaultData) => VaultData
  ) {
    const key = yield* getKey
    configFiles.write(
      configFiles.vault,
      encrypt({ secret: key, text: JSON.stringify(apply(readData(key))) })
    )
  })

  return {
    account: read.pipe(Effect.map(({ account }) => account)),
    connection: (id: string) =>
      read.pipe(Effect.map(({ connections }) => connections[id] ?? null)),
    keyInFile: readKey.pipe(Effect.map(({ keyInFile }) => keyInFile)),
    /** WARN(race): Its own file, encrypted with the vault key, made once and never rewritten, so a command changing the vault meanwhile cannot drop it. */
    linkKey: Effect.gen(function* linkKey() {
      const key = yield* getKey
      return yield* Effect.try({
        catch: causedBy(VaultUnreadable),
        try: () => {
          if (!fs.existsSync(configFiles.linkKey)) {
            const created = machineLink.keyPair()
            configFiles.create(
              configFiles.linkKey,
              encrypt({
                secret: key,
                text: JSON.stringify({
                  publicKey: machineLink.encodeKey(created.publicKey),
                  secretKey: machineLink.encodeKey(created.secretKey),
                }),
              })
            )
          }
          return decodeLinkKey(
            decrypt({
              encryptedText: fs.readFileSync(configFiles.linkKey, 'utf-8'),
              secret: key,
            })
          )
        },
      })
    }),
    removeConnection: (id: string) =>
      change((data) => ({
        ...data,
        connections: omit(data.connections, [id]),
      })),
    reset: Effect.gen(function* reset() {
      configFiles.remove(configFiles.vault)
      configFiles.remove(configFiles.linkKey)
      configFiles.remove(configFiles.key)
      if ((yield* Ref.get(providedKey)) === null) {
        yield* keychain.remove
      }
    }),
    setAccount: (account: VaultData['account']) =>
      change((data) => ({ ...data, account })),
    setConnection: (id: string, connectionString: string) =>
      change((data) => ({
        ...data,
        connections: { ...data.connections, [id]: connectionString },
      })),
    /** WARN(race): Before any other call, so the vault never touches the keychain itself. */
    useKey: (key: string) => Ref.set(providedKey, key),
  }
})

export class Vault extends Context.Service<
  Vault,
  Effect.Success<typeof make>
>()('cli/Vault') {
  static readonly layer = Layer.effect(this, make)
}
