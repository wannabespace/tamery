import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import {
  lstat,
  mkdir,
  open,
  opendir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import { Effect, Semaphore, Stream } from 'effect'

import { FolderFailed } from '../errors'

const FILE_BYTES = 1024 * 1024
const READ_CHARS = 60_000
const LINE_CHARS = 300
const MAX_FILES = 500
const MAX_MATCHES = 200
const MAX_DEPTH = 24
const SCAN_TIME = '20 seconds'

const GENERATED_FOLDERS = new Set([
  'build',
  'coverage',
  'dist',
  'node_modules',
  'target',
  'vendor',
])
const SECRET_FILE =
  /\.env(?:\.|$)|\.(?:jks|kdbx|key|keystore|p12|p8|pem|pfx|ppk)$|^id_(?:dsa|ecdsa|ed25519|rsa)(?:$|[._-](?!pub$))|^(?:credentials|secrets|service[-_]?account)[^/]*\.(?:json|ya?ml|toml)$/iu
// WARN(security): Windows reads `a.pem:x` (a stream), `a.pem.` and `CON` as other files, so such names are refused on every platform.
const WINDOWS_ALIAS = /:|[. ]$|^(?:aux|con|nul|prn|com\d|lpt\d)(?:\..*)?$/iu
const NO_FOLLOW = process.platform === 'win32' ? 0 : constants.O_NOFOLLOW

const failed = (message: string) => new FolderFailed({ message })

const NOT_TEXT = 'Only a UTF-8 text file of up to 1 MB can be read.'
const TOO_BIG = 'A file can be written up to 1 MB.'

const getCode = (error: unknown) =>
  error instanceof Error && 'code' in error ? String(error.code) : 'unknown'

const FAILURES: Record<string, string> = {
  EEXIST: 'A file is already at that path: pass oldText to change it.',
  ELOOP: 'That path is a link, which is never followed here.',
  ENOENT: 'There is no file at that path.',
}

const failedFor = (code: string) =>
  failed(FAILURES[code] ?? `The file could not be opened (${code}).`)

const toFailure = (error: unknown) => failedFor(getCode(error))

const attempt = <A>(work: () => Promise<A>) =>
  Effect.tryPromise({ catch: toFailure, try: work })

const isPrivate = (name: string) =>
  name.startsWith('.') || SECRET_FILE.test(name) || WINDOWS_ALIAS.test(name)

/** WARN(security): A name opening with a dot is refused, which also refuses `..`; a path on another Windows drive stays absolute. */
const isOpen = (base: string, file: string) => {
  const relative = path.relative(base, file)
  return !path.isAbsolute(relative) && !relative.split(path.sep).some(isPrivate)
}

// WARN(security): A `\\host` or `//host` path is refused before the disk is touched: on Windows opening one alone sends the user's sign-in to that host.
const isPublic = (file: string) =>
  !/^[\\/]{2}/u.test(file) &&
  !file
    .slice(path.parse(file).root.length)
    .split(path.sep)
    .filter(Boolean)
    .some(isPrivate)

const getRealPath = (file: string): Effect.Effect<string, FolderFailed> => {
  const parent = path.dirname(file)
  const throughParent = (code: string) =>
    code === 'ENOENT' && parent !== file
      ? Effect.map(getRealPath(parent), (real) =>
          path.join(real, path.basename(file))
        )
      : Effect.fail(failedFor(code))
  return Effect.tryPromise({ catch: getCode, try: () => realpath(file) }).pipe(
    Effect.catch(throughParent)
  )
}

export interface Folder {
  dev: number
  ino: number
  path: string
}

const GONE = failed(
  'The folder is no longer there. The user can pick it again under the message box.'
)

const identify = Effect.fn(function* identify(picked: string) {
  const real = yield* Effect.tryPromise({
    catch: () => GONE,
    try: () => realpath(picked),
  })
  const { dev, ino } = yield* Effect.tryPromise({
    catch: () => GONE,
    try: () => lstat(real),
  })
  return { dev, ino, path: real }
})

// WARN(security): The folder is the one picked, not whatever its path names now: a swapped or relinked folder is refused.
const openFolder = Effect.fn(function* openFolder(folder: Folder) {
  const now = yield* identify(folder.path)
  if (
    now.path !== folder.path ||
    now.dev !== folder.dev ||
    now.ino !== folder.ino
  ) {
    return yield* failed(
      'The folder was moved or replaced since it was picked. The user can pick it again under the message box.'
    )
  }
  return folder.path
})

export type Allow = (
  folder: string,
  file: string
) => Effect.Effect<boolean, FolderFailed>

export interface Access {
  allow: Allow
  confirm: (file: string) => Effect.Effect<void, FolderFailed>
  trash: (file: string) => Effect.Effect<void, FolderFailed>
}

const OFF_LIMITS = failed(
  'That path is off-limits: it is hidden (its name starts with a dot), holds keys or credentials, or is a name Windows reserves.'
)

const resolvePath = Effect.fn(function* resolvePath(
  base: string,
  file: string,
  allow: Allow,
  { isFolder = false, isLink = false } = {}
) {
  const target = path.resolve(
    base,
    file === '~' || file.startsWith('~/')
      ? path.join(homedir(), file.slice(1))
      : file
  )
  if (!isOpen(base, target) && !isPublic(target)) {
    return yield* OFF_LIMITS
  }
  const real = isLink
    ? path.join(yield* getRealPath(path.dirname(target)), path.basename(target))
    : yield* getRealPath(target)
  if (isOpen(base, real)) {
    return real
  }
  if (!isPublic(real)) {
    return yield* OFF_LIMITS
  }
  return (yield* allow(isFolder ? real : path.dirname(real), real))
    ? real
    : yield* failed(
        'The user did not allow this path outside their folder. Work within the folder, or ask them first.'
      )
})

const resolveFile = (
  folder: Folder,
  file: string,
  allow: Allow,
  options?: { isLink: boolean }
) =>
  Effect.flatMap(openFolder(folder), (base) =>
    resolvePath(base, file, allow, options)
  )

// WARN(security): Read through the opened handle, checked to be the file the checked path still names: a swap after the check is refused.
const readOpened = Effect.fn(function* readOpened(file: string) {
  return yield* Effect.acquireUseRelease(
    // oxlint-disable-next-line no-bitwise -- open flags are a bit field
    attempt(() => open(file, constants.O_RDONLY | NO_FOLLOW)),
    (handle) =>
      Effect.gen(function* readHandle() {
        const opened = yield* attempt(() => handle.stat())
        if (!opened.isFile() || opened.size > FILE_BYTES) {
          return yield* failed(NOT_TEXT)
        }
        if (opened.nlink > 1) {
          return yield* failed(
            'That file has other hard links, which may be outside the folder, so it is never opened.'
          )
        }
        const named = yield* attempt(() => stat(file))
        if (
          (yield* attempt(() => realpath(file))) !== file ||
          named.ino !== opened.ino ||
          named.dev !== opened.dev
        ) {
          return yield* failed('The file changed while it was opened.')
        }
        const buffer = Buffer.alloc(FILE_BYTES + 1)
        const { bytesRead } = yield* attempt(() =>
          handle.read(buffer, 0, buffer.length, 0)
        )
        if (bytesRead > FILE_BYTES) {
          return yield* failed(NOT_TEXT)
        }
        return { bytes: buffer.subarray(0, bytesRead), mode: opened.mode }
      }),
    (handle) => Effect.promise(() => handle.close())
  )
})

const readText = Effect.fn(function* readText(file: string) {
  const { bytes, mode } = yield* readOpened(file)
  // WARN(engine): `fatal`, or an edit would write replacement characters over a file in another encoding.
  const text = yield* Effect.try({
    catch: () => failed(NOT_TEXT),
    try: () =>
      new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes),
  })
  return text.includes('\0') ? yield* failed(NOT_TEXT) : { mode, text }
})

// WARN(security): A symlink or junction is neither a file nor a folder here, so the walk never leaves the folder.
const walk = (folder: string, depth = 0): Stream.Stream<string> =>
  Stream.unwrap(
    Effect.map(
      attempt(() => opendir(folder)),
      (dir) => Stream.fromAsyncIterable(dir, toFailure)
    )
  ).pipe(
    Stream.catchCause(() => Stream.empty),
    Stream.filter((entry) => !isPrivate(entry.name)),
    Stream.flatMap((entry) => {
      const file = path.join(folder, entry.name)
      if (entry.isFile()) {
        return Stream.make(file)
      }
      return entry.isDirectory() &&
        depth < MAX_DEPTH &&
        !GENERATED_FOLDERS.has(entry.name.toLowerCase())
        ? walk(file, depth + 1)
        : Stream.empty
    })
  )

export interface FilesInput {
  contains: string | null
  folder: string | null
}

const findFiles = (folder: Folder, input: FilesInput, allow: Allow) =>
  Stream.unwrap(
    Effect.gen(function* openFiles() {
      const base = yield* openFolder(folder)
      const from = input.folder
        ? yield* resolvePath(base, input.folder, allow, { isFolder: true })
        : base
      return walk(from).pipe(
        Stream.map((file) => ({
          file,
          name: isOpen(base, file)
            ? path.relative(base, file).replaceAll(path.sep, '/')
            : file,
        })),
        Stream.filter(({ name }) =>
          name.toLowerCase().includes(input.contains?.toLowerCase() ?? '')
        )
      )
    })
  )

const collect = <A>(found: Stream.Stream<A, FolderFailed>, max: number) =>
  found.pipe(
    Stream.take(max + 1),
    Stream.runCollect,
    Effect.timeoutOrElse({
      duration: SCAN_TIME,
      orElse: () =>
        Effect.fail(
          failed(
            'The folder is too big to go through. The user can pick a smaller one under the message box.'
          )
        ),
    }),
    Effect.map((all) => ({
      items: all.slice(0, max),
      truncated: all.length > max,
    }))
  )

const getMatches = function* getMatches(
  path_: string,
  text: string,
  query: string
) {
  const lowered = query.toLowerCase()
  for (const [index, line] of text.split('\n').entries()) {
    if (line.toLowerCase().includes(lowered)) {
      yield {
        line: index + 1,
        path: path_,
        text: line.trim().slice(0, LINE_CHARS),
      }
    }
  }
}

// WARN(race): Edits read, change and write under one lock, so two changes to a file never overwrite each other.
const writing = Semaphore.makeUnsafe(1)

const replaceFile = Effect.fn(function* replaceFile(
  file: string,
  text: string,
  mode: number
) {
  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${randomUUID()}.tamery`
  )
  yield* attempt(async () => {
    await writeFile(temporary, text, { flag: 'wx', mode })
    await rename(temporary, file)
  }).pipe(
    Effect.tapError(() => Effect.promise(() => rm(temporary, { force: true })))
  )
})

const changeText = Effect.fn(function* changeText(
  file: string,
  input: { newText: string; oldText: string }
) {
  const { mode, text } = yield* readText(file)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const [oldText, newText] = [input.oldText, input.newText].map((part) =>
    part.replaceAll(/\r?\n/gu, eol)
  ) as [string, string]
  const [before, after, ...more] = text.split(oldText)
  if (
    !oldText ||
    before === undefined ||
    after === undefined ||
    more.length > 0
  ) {
    return yield* failed(
      'oldText must be in the file exactly once. Read the file again.'
    )
  }
  const changed = before + newText + after
  if (Buffer.byteLength(changed) > FILE_BYTES) {
    return yield* failed(TOO_BIG)
  }
  yield* replaceFile(file, changed, mode)
})

export const files = {
  open: openFolder,
  delete: Effect.fn(function* deleteFile(
    folder: Folder,
    input: { path: string },
    { allow, confirm, trash }: Access
  ) {
    const file = yield* resolveFile(folder, input.path, allow, {
      isLink: true,
    })
    const stats = yield* attempt(() => lstat(file))
    if (stats.isDirectory()) {
      return yield* failed('Only a file can be deleted, never a folder.')
    }
    yield* confirm(file)
    yield* Semaphore.withPermit(writing)(trash(file))
    return { deleted: true }
  }),
  edit: Effect.fn(function* edit(
    folder: Folder,
    input: { newText: string; oldText: string | null; path: string },
    { allow, confirm }: Access
  ) {
    if (Buffer.byteLength(input.newText) > FILE_BYTES) {
      return yield* failed(TOO_BIG)
    }
    const file = yield* resolveFile(folder, input.path, allow)
    yield* confirm(file)
    const { oldText } = input
    yield* Semaphore.withPermit(writing)(
      oldText === null
        ? attempt(async () => {
            await mkdir(path.dirname(file), { recursive: true })
            // WARN(security): `wx` also refuses a dangling symlink, which would create its target outside the folder.
            await writeFile(file, input.newText, { flag: 'wx' })
          })
        : changeText(file, { newText: input.newText, oldText })
    )
    return { saved: true }
  }),
  identify,
  list: Effect.fn(function* list(
    folder: Folder,
    input: FilesInput,
    { allow }: Pick<Access, 'allow'>
  ) {
    const { items, truncated } = yield* collect(
      findFiles(folder, input, allow),
      MAX_FILES
    )
    return { files: items.map(({ name }) => name), truncated }
  }),
  read: Effect.fn(function* read(
    folder: Folder,
    input: { line: number; path: string },
    { allow }: Pick<Access, 'allow'>
  ) {
    const { text } = yield* Effect.flatMap(
      resolveFile(folder, input.path, allow),
      readText
    )
    const rest = text
      .split('\n')
      .slice(Math.max(input.line, 1) - 1)
      .join('\n')
    return {
      text: rest.slice(0, READ_CHARS),
      truncated: rest.length > READ_CHARS,
    }
  }),
  search: Effect.fn(function* search(
    folder: Folder,
    input: FilesInput & { text: string },
    { allow }: Pick<Access, 'allow'>
  ) {
    const { items, truncated } = yield* collect(
      findFiles(folder, input, allow).pipe(
        Stream.mapEffect(
          ({ file, name }) =>
            readText(file).pipe(
              Effect.map(({ text }) => getMatches(name, text, input.text)),
              Effect.orElseSucceed(() => [])
            ),
          { concurrency: 8 }
        ),
        Stream.flattenIterable
      ),
      MAX_MATCHES
    )
    return { matches: items, truncated }
  }),
}
