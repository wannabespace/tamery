import {
  mkdir,
  readdir,
  readFile,
  realpath,
  stat,
  writeFile,
} from 'node:fs/promises'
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

const resolveFile = Effect.fn(function* resolveFile(
  root: string,
  file: string
) {
  const base = yield* openFolder(root)
  const target = path.resolve(base, file)
  const refused = failed(
    'That path is off-limits: it is outside the folder, hidden (its name starts with a dot) or holds keys.'
  )
  // WARN(security): Checked before the disk is touched too: on Windows a `\\host` path alone sends the user's sign-in to that host.
  if (!isOpen(base, target)) {
    return yield* refused
  }
  const real = yield* attempt(() => getRealPath(target))
  return isOpen(base, real) ? real : yield* refused
})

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

const findFiles = (root: string, contains: string | null) =>
  Stream.unwrap(
    Effect.map(openFolder(root), (base) =>
      Stream.fromAsyncIterable(walk(base), () =>
        failed('The folder could not be read.')
      ).pipe(
        Stream.map((file) => ({
          file,
          name: path.relative(base, file).replaceAll(path.sep, '/'),
        })),
        Stream.filter(({ name }) =>
          name.toLowerCase().includes(contains?.toLowerCase() ?? '')
        )
      )
    )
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
  edit: Effect.fn(function* edit(
    root: string,
    input: { newText: string; oldText: string | null; path: string }
  ) {
    const file = yield* resolveFile(root, input.path)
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
    input: { contains: string | null }
  ) {
    const { items, truncated } = yield* collect(
      findFiles(root, input.contains),
      MAX_FILES
    )
    return { files: items.map(({ name }) => name), truncated }
  }),
  read: Effect.fn(function* read(
    root: string,
    input: { line: number; path: string }
  ) {
    const text = yield* Effect.flatMap(resolveFile(root, input.path), readText)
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
    input: { contains: string | null; text: string }
  ) {
    const { items, truncated } = yield* collect(
      findFiles(root, input.contains).pipe(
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
