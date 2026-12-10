import {
  mkdir,
  readdir,
  readFile,
  realpath,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import { Effect, Stream } from 'effect'

import { FolderFailed } from '../errors'

const FILE_BYTES = 1024 * 1024
const READ_CHARS = 60_000
const LINE_CHARS = 300
const MAX_FILES = 500
const MAX_MATCHES = 200
const SCAN_TIME = '20 seconds'

const GENERATED_FOLDERS = new Set([
  'build',
  'coverage',
  'dist',
  'node_modules',
  'target',
  'vendor',
])
const SECRET_FILE = /\.(?:env|key|p12|pem|pfx)$/iu

const failed = (message: string) => new FolderFailed({ message })

const NOT_TEXT = 'Only a UTF-8 text file of up to 1 MB can be read.'

const getCode = (error: unknown) =>
  error instanceof Error && 'code' in error ? String(error.code) : 'unknown'

const FAILURES: Record<string, string> = {
  EEXIST: 'A file is already at that path: pass oldText to change it.',
  ENOENT: 'There is no file at that path.',
}

const attempt = <A>(work: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (error) =>
      failed(
        FAILURES[getCode(error)] ??
          `The file could not be opened (${getCode(error)}).`
      ),
    try: work,
  })

const isPrivate = (name: string) =>
  name.startsWith('.') || SECRET_FILE.test(name)

/** WARN(security): A name opening with a dot is refused, which also refuses `..`; a path on another Windows drive stays absolute. */
const isOpen = (base: string, file: string) => {
  const relative = path.relative(base, file)
  return !path.isAbsolute(relative) && !relative.split(path.sep).some(isPrivate)
}

// WARN(security): A `\\host` or `//host` path is refused before the disk is touched: on Windows opening one alone sends the user's sign-in to that host.
const isPublic = (file: string) =>
  !/^[\\/]{2}/u.test(file) && !file.split(path.sep).some(isPrivate)

const getRealPath = async (file: string): Promise<string> => {
  try {
    return await realpath(file)
  } catch (error) {
    if (getCode(error) !== 'ENOENT') {
      throw error
    }
    return path.join(await getRealPath(path.dirname(file)), path.basename(file))
  }
}

const openFolder = (root: string) =>
  Effect.tryPromise({
    catch: () =>
      failed(
        'The folder is no longer there. The user can pick it again under the message box.'
      ),
    try: () => realpath(root),
  })

export type Allow = (folder: string) => Effect.Effect<boolean>

const refuseOutside: Allow = () => Effect.succeed(false)

const OFF_LIMITS = failed(
  'That path is off-limits: it is hidden (its name starts with a dot) or holds keys.'
)

const resolvePath = Effect.fn(function* resolvePath(
  base: string,
  file: string,
  allow: Allow,
  isFolder = false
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
  const real = yield* attempt(() => getRealPath(target))
  if (isOpen(base, real)) {
    return real
  }
  if (!isPublic(real)) {
    return yield* OFF_LIMITS
  }
  return (yield* allow(isFolder ? real : path.dirname(real)))
    ? real
    : yield* failed(
        'The user did not allow this path outside their folder. Work within the folder, or ask them first.'
      )
})

const resolveFile = (root: string, file: string, allow: Allow) =>
  Effect.flatMap(openFolder(root), (base) => resolvePath(base, file, allow))

const readText = Effect.fn(function* readText(file: string) {
  const stats = yield* attempt(() => stat(file))
  if (!stats.isFile() || stats.size > FILE_BYTES) {
    return yield* failed(NOT_TEXT)
  }
  const bytes = yield* attempt(() => readFile(file))
  // WARN(engine): `fatal`, or an edit would write replacement characters over a file in another encoding.
  return yield* Effect.try({
    catch: () => failed(NOT_TEXT),
    try: () =>
      new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes),
  }).pipe(
    Effect.filterOrFail(
      (text) => !text.includes('\0'),
      () => failed(NOT_TEXT)
    )
  )
})

// WARN(security): A symlink is neither a file nor a folder here, so the walk never leaves the folder.
const walk = async function* walk(folder: string): AsyncGenerator<string> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    const file = path.join(folder, entry.name)
    if (isPrivate(entry.name)) {
      continue
    }
    if (entry.isFile()) {
      yield file
    } else if (entry.isDirectory() && !GENERATED_FOLDERS.has(entry.name)) {
      yield* walk(file)
    }
  }
}

export interface FilesInput {
  contains: string | null
  folder: string | null
}

const findFiles = (root: string, input: FilesInput, allow: Allow) =>
  Stream.unwrap(
    Effect.gen(function* openFiles() {
      const base = yield* openFolder(root)
      const from = input.folder
        ? yield* resolvePath(base, input.folder, allow, true)
        : base
      return Stream.fromAsyncIterable(walk(from), () =>
        failed('The folder could not be read.')
      ).pipe(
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

const getMatches = (path_: string, text: string, query: string) =>
  text.split('\n').flatMap((line, index) =>
    line.toLowerCase().includes(query.toLowerCase())
      ? [
          {
            line: index + 1,
            path: path_,
            text: line.trim().slice(0, LINE_CHARS),
          },
        ]
      : []
  )

export const files = {
  delete: Effect.fn(function* deleteFile(
    root: string,
    input: { path: string },
    allow: Allow = refuseOutside
  ) {
    const file = yield* resolveFile(root, input.path, allow)
    const stats = yield* attempt(() => stat(file))
    if (!stats.isFile()) {
      return yield* failed('Only a file can be deleted, never a folder.')
    }
    yield* attempt(() => unlink(file))
    return { deleted: true }
  }),
  edit: Effect.fn(function* edit(
    root: string,
    input: { newText: string; oldText: string | null; path: string },
    allow: Allow = refuseOutside
  ) {
    const file = yield* resolveFile(root, input.path, allow)
    if (!input.oldText) {
      yield* attempt(() => mkdir(path.dirname(file), { recursive: true }))
      // WARN(security): `wx` also refuses a dangling symlink, which would create its target outside the folder.
      yield* attempt(() => writeFile(file, input.newText, { flag: 'wx' }))
      return { saved: true }
    }
    const text = yield* readText(file)
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const [oldText, newText] = [input.oldText, input.newText].map((part) =>
      part.replaceAll(/\r?\n/gu, eol)
    ) as [string, string]
    const [before, after, ...more] = text.split(oldText)
    if (before === undefined || after === undefined || more.length > 0) {
      return yield* failed(
        'oldText must be in the file exactly once. Read the file again.'
      )
    }
    yield* attempt(() => writeFile(file, before + newText + after))
    return { saved: true }
  }),
  list: Effect.fn(function* list(
    root: string,
    input: FilesInput,
    allow: Allow = refuseOutside
  ) {
    const { items, truncated } = yield* collect(
      findFiles(root, input, allow),
      MAX_FILES
    )
    return { files: items.map(({ name }) => name), truncated }
  }),
  read: Effect.fn(function* read(
    root: string,
    input: { line: number; path: string },
    allow: Allow = refuseOutside
  ) {
    const text = yield* Effect.flatMap(
      resolveFile(root, input.path, allow),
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
    root: string,
    input: FilesInput & { text: string },
    allow: Allow = refuseOutside
  ) {
    const { items, truncated } = yield* collect(
      findFiles(root, input, allow).pipe(
        Stream.mapEffect(
          ({ file, name }) =>
            readText(file).pipe(
              Effect.map((text) => getMatches(name, text, input.text)),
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
