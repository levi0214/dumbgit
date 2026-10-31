import { lstatSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

// Core repo state and git process helpers.
export class GitError extends Error {
  override readonly name = 'GitError'

  constructor(
    message: string,
    readonly exitCode: number,
  ) {
    super(message)
  }
}

export type HeadInfo =
  | { kind: 'branch'; name: string; sha: string; upstream?: string }
  | { kind: 'detached'; sha: string; previousBranch?: string }

export function isCommitOid(value: string): boolean {
  return /^[a-f0-9]{7,40}$/i.test(value)
}

/** Working tree all git commands run in. `initRepo` sets this once per process. */
let repoRoot = process.cwd()
const lastBranchByRepo = new Map<string, string>()

/**
 * Bind dumbgit to a working tree at boot: validates `dir` is inside a
 * git repo and stores it as the process-wide root. Throws GitError if
 * the directory is not a git tree.
 */
export async function initRepo(dir: string): Promise<void> {
  const { code, stdout, stderr } = await spawnGit(
    ['rev-parse', '--show-toplevel'],
    dir,
  )
  if (code !== 0) {
    throw new GitError(stderr.trim() || 'not a git repository', code)
  }
  repoRoot = realpathSync(stdout.trim())
}

export function getCurrentRepo(): string {
  return repoRoot
}

async function previousReflogBranch(cwd = repoRoot): Promise<string | undefined> {
  const prev = await spawnGit(['rev-parse', '--abbrev-ref', '@{-1}'], cwd)
  const name = prev.code === 0 ? prev.stdout.trim() : ''
  return name && name !== 'HEAD' && !name.includes('@') ? name : undefined
}

/** Network ops (push/pull) can hang on auth prompts or unreachable remotes. */
const NETWORK_GIT_TIMEOUT_MS = 45_000

export async function spawnGit(
  args: string[],
  cwd: string = repoRoot,
  opts?: { timeoutMs?: number; name?: string; env?: Record<string, string> },
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(['git', ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
    cwd,
    // Own process group: on timeout we kill the group, taking remote helpers
    // (git-remote-https) with it — a bare kill only removes `git` itself.
    detached: true,
    // GUI has no TTY — never block waiting for a password prompt.
    env: { ...process.env, ...opts?.env, GIT_TERMINAL_PROMPT: '0' },
  })

  const collect = (async () => {
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    return { code, stdout, stderr }
  })()

  if (opts?.timeoutMs == null) return collect

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<{ code: number; stdout: string; stderr: string }>(
    (resolve) => {
      timer = setTimeout(() => {
        // Negative pid = the whole process group (git + helpers).
        try {
          process.kill(-proc.pid, 'SIGKILL')
        } catch {
          /* already gone */
        }
        resolve({
          code: 137,
          stdout: '',
          stderr: `git ${opts?.name ?? 'command'} timed out after ${Math.round((opts?.timeoutMs ?? 0) / 1000)}s`,
        })
      }, opts.timeoutMs)
    },
  )

  try {
    return await Promise.race([collect, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** Probe `dir` without changing the current repo. */
export async function isGitRepo(dir: string): Promise<boolean> {
  const { code } = await spawnGit(['rev-parse', '--git-dir'], dir)
  return code === 0
}

/**
 * Cheap workspace change token.
 *
 * `git status` detects state/path changes; file stats also detect subsequent
 * edits while a path remains in the same ` M` / `??` porcelain state.
 * Ignored files are absent, so build output does not invalidate snapshots.
 */
export async function workspaceRepoFingerprint(
  cwd = repoRoot,
): Promise<string> {
  const status = await spawnGit(
    ['status', '--porcelain=v1', '-z', '--untracked-files=all'],
    cwd,
  )
  if (status.code !== 0) {
    throw new GitError(
      status.stderr.trim() || `git status failed (${status.code})`,
      status.code,
    )
  }

  const records = status.stdout.split('\0')
  const paths = new Set<string>()
  for (let i = 0; i < records.length; i++) {
    const record = records[i] ?? ''
    if (record.length < 4) continue
    const mark = record.slice(0, 2)
    const filePath = record.slice(3)
    if (filePath) paths.add(filePath)
    if (mark.includes('R') || mark.includes('C')) {
      const previousPath = records[++i] ?? ''
      if (previousPath) paths.add(previousPath)
    }
  }

  const root = path.resolve(cwd)
  const stats: string[] = []
  for (const filePath of [...paths].sort()) {
    const absolute = path.resolve(root, filePath)
    const insideRoot =
      absolute === root || absolute.startsWith(`${root}${path.sep}`)
    if (!insideRoot) continue
    try {
      const stat = statSync(absolute)
      stats.push(
        `${filePath}\x1f${stat.size}\x1f${stat.mtimeMs}\x1f${stat.ctimeMs}`,
      )
    } catch {
      stats.push(`${filePath}\x1fmissing`)
    }
  }

  return `${status.stdout}\x1e${stats.join('\x1e')}`
}

async function gitOrThrow(args: string[], cwd = repoRoot): Promise<string> {
  const { code, stdout, stderr } = await spawnGit(args, cwd)
  if (code !== 0) {
    throw new GitError(stderr.trim() || `git exited with status ${code}`, code)
  }
  return stdout.replace(/\n+$/, '')
}

export async function headInfo(cwd = repoRoot): Promise<HeadInfo> {
  const head = await spawnGit(['rev-parse', 'HEAD'], cwd)
  if (head.code !== 0) {
    throw new GitError(
      head.stderr.trim() || `git rev-parse failed (${head.code})`,
      head.code,
    )
  }
  const sha = head.stdout.trim()
  const sym = await spawnGit(['symbolic-ref', '-q', '--short', 'HEAD'], cwd)
  if (sym.code === 0) {
    const name = sym.stdout.trim()
    if (name) lastBranchByRepo.set(cwd, name)
    // "main" has no upstream until push.autoSetupRemote publishes it first.
    const up = await spawnGit(
      ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'],
      cwd,
    )
    const upstream = up.code === 0 ? up.stdout.trim() || undefined : undefined
    return { kind: 'branch', name, sha, upstream }
  }
  const previousBranch =
    lastBranchByRepo.get(cwd) ?? (await previousReflogBranch(cwd))
  if (previousBranch) lastBranchByRepo.set(cwd, previousBranch)
  return { kind: 'detached', sha, previousBranch }
}

/** Strip SGR sequences so we can regex-match hashes and decorations. */
export function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;:]*m/g, '')
}

// Graph log rows.
export type GraphCommitRow = {
  /** Full parent hashes in Git's stored order (first parent first). */
  parents: string[]
  /** Full 40-char hex, for copy / URLs. */
  shaFull: string
  /** Abbreviated hash from git `%h` (matches log elsewhere). */
  shaShort: string
  decorateRaw: string
  subject: string
  author: string
  date: string
  /** True iff this commit is reachable from current HEAD. */
  inHistory: boolean
}

export type GraphRow = { kind: 'commit'; row: GraphCommitRow }

/** Full hashes reachable from HEAD. Empty on failure. */
async function reachableShas(cwd = repoRoot): Promise<Set<string>> {
  const { code, stdout } = await spawnGit(['rev-list', 'HEAD'], cwd)
  if (code !== 0) return new Set()
  const set = new Set<string>()
  for (const line of stdout.split('\n')) {
    const t = line.trim().toLowerCase()
    if (/^[a-f0-9]{40}$/.test(t)) set.add(t)
  }
  return set
}

/** Commits in date order. The view derives graph lanes from hashes + parents. */
export async function logGraphRows(
  limit = 50,
  cwd = repoRoot,
): Promise<GraphRow[]> {
  const { code, stdout, stderr } = await spawnGit([
    'log',
    '--date-order',
    '--exclude=refs/stash',
    '--all',
    '--pretty=format:\x1f%H\x1f%h\x1f%P\x1f%d\x1f%s\x1f%an\x1f%aI\x1f',
    '--decorate=full',
    '--color=always',
    '-n',
    String(limit),
  ], cwd)

  if (code !== 0) {
    const err = stderr.trim()
    if (
      err.includes('does not have any commits yet') ||
      err.includes('does not have any commits')
    ) {
      return []
    }
    throw new GitError(err || 'git log failed', code)
  }

  // Match on full %H — never %h. In larger repos Git widens %h past 7 chars,
  // so a fixed 7-char prefix set would mark every row as out-of-history (dim).
  const reachable = await reachableShas(cwd)
  const text = stdout.replace(/\n+$/, '')
  const rows: GraphRow[] = []

  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const parts = line.split('\x1f')
    if (parts.length >= 8) {
      const shaFull = (parts[1] ?? '').trim()
      const shaShort = (parts[2] ?? '').trim()
      const parents = (parts[3] ?? '').trim().split(/\s+/).filter(Boolean)
      const decorateRaw = parts[4] ?? ''
      const subject = parts[5] ?? ''
      const author = parts[6] ?? ''
      const date = parts[7] ?? ''
      if (
        /^[a-f0-9]{7,40}$/i.test(shaFull) &&
        /^[a-f0-9]{7,40}$/i.test(shaShort)
      ) {
        const fullKey = shaFull.toLowerCase()
        rows.push({
          kind: 'commit',
          row: {
            parents,
            shaFull,
            shaShort,
            decorateRaw,
            subject,
            author,
            date,
            inHistory:
              reachable.size === 0 ? true : reachable.has(fullKey),
          },
        })
      }
    }
  }

  return rows
}

// Branch, checkout, and push actions.
export async function checkoutBranch(
  name: string,
  cwd = repoRoot,
): Promise<{ ok: true } | { ok: false; stderr: string }> {
  // `--guess`: a name that only exists as `<remote>/<name>` becomes a tracking branch.
  const { code, stderr } = await spawnGit(['switch', '--guess', '--', name], cwd)
  if (code === 0) return { ok: true }
  return {
    ok: false,
    stderr: stderr.trim() || `git switch failed (${code})`,
  }
}

export async function checkoutCommit(
  sha: string,
  cwd = repoRoot,
): Promise<{ ok: true } | { ok: false; stderr: string }> {
  if (!isCommitOid(sha)) return { ok: false, stderr: 'invalid commit sha' }
  const { code, stderr } = await spawnGit(
    ['switch', '--detach', '--', sha],
    cwd,
  )
  if (code === 0) return { ok: true }
  return {
    ok: false,
    stderr: stderr.trim() || `git switch --detach failed (${code})`,
  }
}

/** Create a new branch at `sha` without switching (`git branch name sha`). */
export async function createBranchAt(
  sha: string,
  name: string,
  cwd = repoRoot,
): Promise<{ ok: true } | { ok: false; stderr: string }> {
  if (!isCommitOid(sha)) return { ok: false, stderr: 'invalid commit sha' }
  const validName = await spawnGit(
    ['check-ref-format', `refs/heads/${name}`],
    cwd,
  )
  if (validName.code !== 0) {
    return { ok: false, stderr: 'invalid branch name' }
  }
  const { code, stderr } = await spawnGit(['branch', '--', name, sha], cwd)
  if (code === 0) return { ok: true }
  return {
    ok: false,
    stderr: stderr.trim() || `git branch failed (${code})`,
  }
}

// Commit summaries, file lists, and patches.
export type CommitFile = {
  status: string
  path: string
  /** Line counts from `git show --numstat`. */
  added?: number
  deleted?: number
  /** `-\\t-\\t` lines from numstat */
  binary?: boolean
}

export type TagInfo = {
  name: string
  message?: string
}

export type CommitSummary = {
  subject: string
  body: string
  author: string
  date: string
  tags: TagInfo[]
  files: CommitFile[]
}

const TAG_REF_FIELD = '\x1f'

/** Parse one line from `git for-each-ref --format=…` tag batch output. */
export function parseTagForEachRefLine(line: string): {
  name: string
  objectType: string
} | null {
  const trimmed = line.trimEnd()
  if (!trimmed) return null
  const [name = '', objectType = ''] = trimmed.split(TAG_REF_FIELD)
  if (!name) return null
  return { name, objectType }
}

async function annotatedTagMessage(
  name: string,
  cwd = repoRoot,
): Promise<string | undefined> {
  const r = await spawnGit(['tag', '-l', name, '--format=%(contents)'], cwd)
  if (r.code !== 0) return undefined
  const message = r.stdout.trimEnd()
  return message || undefined
}

async function tagsAtCommit(sha: string, cwd = repoRoot): Promise<TagInfo[]> {
  const r = await spawnGit([
    'for-each-ref',
    `--points-at=${sha}`,
    'refs/tags',
    '--format',
    `%(refname:short)${TAG_REF_FIELD}%(objecttype)`,
  ], cwd)
  if (r.code !== 0 || !r.stdout.trim()) return []

  const parsed = r.stdout
    .trimEnd()
    .split('\n')
    .map(parseTagForEachRefLine)
    .filter((t): t is NonNullable<typeof t> => t !== null)

  return Promise.all(
    parsed.map(async (row) => {
      if (row.objectType === 'commit') return { name: row.name }
      return {
        name: row.name,
        message: await annotatedTagMessage(row.name, cwd),
      }
    }),
  )
}

type Numstat = { added?: number; deleted?: number; binary: boolean }

function parseNumstat(stdout: string): Map<string, Numstat> {
  const m = new Map<string, Numstat>()
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue
    const tabs = line.split('\t')
    if (tabs.length < 3) continue
    const path = tabs.slice(2).join('\t')
    const a = tabs[0] ?? ''
    const b = tabs[1] ?? ''
    const binary = a === '-' && b === '-'
    const ai = binary ? NaN : Number.parseInt(a, 10)
    const bi = binary ? NaN : Number.parseInt(b, 10)
    m.set(path, {
      binary,
      added: Number.isFinite(ai) ? ai : undefined,
      deleted: Number.isFinite(bi) ? bi : undefined,
    })
  }
  return m
}

function mergeNumstat<
  T extends {
    path: string
    added?: number
    deleted?: number
    binary?: boolean
  },
>(files: T[], stats: Map<string, Numstat>): T[] {
  return files.map((f) => {
    let st = stats.get(f.path)
    if (!st && f.path.includes(' → ')) {
      const parts = f.path.split(' → ').map((s) => s.trim())
      st = stats.get(parts[parts.length - 1]!) ?? stats.get(parts[0]!)
    }
    if (!st) return f
    return {
      ...f,
      added: st.added,
      deleted: st.deleted,
      binary: st.binary,
    }
  })
}

function parseShowNameStatus(stdout: string): CommitFile[] {
  const files: CommitFile[] = []
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue
    const tabs = line.split('\t')
    const status = tabs[0] ?? ''
    const path = tabs.slice(1).join(' → ')
    if (path) files.push({ status, path })
  }
  return files
}

/** Full message, author, ISO date, changed files — no patch body (cheap). */
export async function commitSummary(
  sha: string,
  opts: { includeTags?: boolean } = {},
  cwd = repoRoot,
): Promise<{ ok: true; value: CommitSummary } | { ok: false; stderr: string }> {
  if (!isCommitOid(sha)) {
    return { ok: false, stderr: 'invalid commit sha' }
  }
  const meta = await spawnGit(
    [
      'log',
      '-1',
      '--format=%s%x00%b%x00%an%x00%aI',
      '--end-of-options',
      sha,
    ],
    cwd,
  )
  if (meta.code !== 0) {
    return { ok: false, stderr: meta.stderr.trim() || `git log failed (${meta.code})` }
  }
  const [
    subjectRaw = '',
    bodyRaw = '',
    authorRaw = '',
    dateRaw = '',
  ] = meta.stdout.split('\0')
  const subject = subjectRaw.trimEnd()
  const body = bodyRaw.trimEnd()
  const author = authorRaw.trim()
  const date = dateRaw.trim()

  const fileShow = await spawnGit([
    'show',
    '--name-status',
    '--format=',
    '--no-color',
    '--end-of-options',
    sha,
  ], cwd)
  if (fileShow.code !== 0) {
    return {
      ok: false,
      stderr: fileShow.stderr.trim() || `git show --name-status failed (${fileShow.code})`,
    }
  }

  const numstat = await spawnGit(
    ['show', '--numstat', '--format=', '--end-of-options', sha],
    cwd,
  )
  let files = parseShowNameStatus(fileShow.stdout)
  if (numstat.code === 0) {
    files = mergeNumstat(files, parseNumstat(numstat.stdout))
  }
  const tags = opts.includeTags ? await tagsAtCommit(sha, cwd) : []

  return {
    ok: true,
    value: {
      subject,
      body,
      author,
      date,
      tags,
      files,
    },
  }
}

export type ImagePreview = { src?: string; message?: string; previous?: boolean }
type FilePatchResult =
  | { ok: true; patch: string; image?: ImagePreview }
  | { ok: false; stderr: string }

const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
}
const IMAGE_MAX_BYTES = 10 * 1024 * 1024

/** Keep image bytes out of text decoding; data URLs also isolate SVG from the app origin. */
async function imagePreview(
  rel: string, refs: string[] | null, cwd: string, previous = false,
): Promise<ImagePreview | undefined> {
  const mime = IMAGE_TYPES[path.extname(rel).toLowerCase()]
  if (!mime) return undefined
  const unavailable = { message: 'Image preview unavailable', previous }
  const tooLarge = { message: 'Image is too large to preview (10 MB limit)', previous }
  try {
    let bytes: Uint8Array
    if (refs) {
      let oid = ''
      for (const ref of refs) {
        const resolved = await spawnGit(['rev-parse', '--verify', '--end-of-options', `${ref}:${rel}`], cwd)
        if (resolved.code === 0 && /^[a-f0-9]{40,64}$/i.test(resolved.stdout.trim())) {
          oid = resolved.stdout.trim()
          break
        }
      }
      if (!oid) return unavailable
      const size = await spawnGit(['cat-file', '-s', oid], cwd)
      if (size.code !== 0) return unavailable
      if (Number(size.stdout) > IMAGE_MAX_BYTES) return tooLarge
      const proc = Bun.spawn(['git', 'cat-file', 'blob', oid], { cwd, stdout: 'pipe', stderr: 'ignore' })
      const [buffer, code] = await Promise.all([new Response(proc.stdout).arrayBuffer(), proc.exited])
      if (code !== 0) return unavailable
      bytes = new Uint8Array(buffer)
    } else {
      const root = realpathSync(cwd)
      const absolute = path.resolve(root, rel)
      if (!lstatSync(absolute).isFile()) return unavailable
      const relative = path.relative(root, realpathSync(absolute))
      if (relative.startsWith('../') || path.isAbsolute(relative)) return unavailable
      const file = Bun.file(absolute)
      if (file.size > IMAGE_MAX_BYTES) return tooLarge
      bytes = new Uint8Array(await file.arrayBuffer())
    }
    if (bytes.byteLength > IMAGE_MAX_BYTES) return tooLarge
    return { src: `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`, previous }
  } catch {
    return unavailable
  }
}

/** Unified diff for one file in a commit; `displayPath` must match `commitSummary()` (renames use `old → new`). */
export async function commitFilePatch(
  sha: string,
  displayPath: string,
  files?: CommitFile[],
  cwd = repoRoot,
): Promise<FilePatchResult> {
  if (!files) {
    const summary = await commitSummary(sha, {}, cwd)
    if (!summary.ok) return summary
    files = summary.value.files
  }
  const file = files.find((f) => f.path === displayPath)
  if (!file) {
    return {
      ok: false,
      stderr: 'path not in commit file list',
    }
  }

  const raw = gitDiffPath(displayPath)
  if (!raw) return { ok: false, stderr: 'invalid path' }

  const deleted = file.status === 'D'
  const image = await imagePreview(raw, [deleted ? `${sha}^1` : sha], cwd, deleted)
  if (image) return { ok: true, patch: '', image }

  const paths = file.status.startsWith('R') ? displayPath.split(' → ') : [raw]
  const patch = await spawnGit([
    'show',
    '--format=',
    '--no-color',
    '--end-of-options',
    sha,
    '--',
    ...paths.map((p) => `:(literal)${p}`),
  ], cwd)
  if (patch.code !== 0) {
    return {
      ok: false,
      stderr: patch.stderr.trim() || `git show failed (${patch.code})`,
    }
  }
  return { ok: true, patch: patch.stdout.trimEnd() }
}

export async function push(cwd = repoRoot): Promise<
  { ok: true } | { ok: false; stderr: string }
> {
  // Auto set upstream on first push of a branch; no-op when upstream exists.
  const { code, stdout, stderr } = await spawnGit(
    ['-c', 'push.autoSetupRemote=true', 'push'],
    cwd,
    { timeoutMs: NETWORK_GIT_TIMEOUT_MS, name: 'push' },
  )
  if (code === 0) return { ok: true }
  return { ok: false, stderr: stderr.trim() || stdout.trim() || `git push failed (${code})` }
}

/** Fast-forward only — refuse merge/rebase so conflicts stay out of scope. */
export async function pull(cwd = repoRoot): Promise<
  { ok: true } | { ok: false; stderr: string }
> {
  const { code, stdout, stderr } = await spawnGit(['pull', '--ff-only'], cwd, {
    timeoutMs: NETWORK_GIT_TIMEOUT_MS,
    name: 'pull',
  })
  if (code !== 0) {
    return { ok: false, stderr: stderr.trim() || stdout.trim() || `git pull failed (${code})` }
  }
  await fastForwardBehindBranches(cwd)
  return { ok: true }
}

/**
 * After a fetch, move local branches that are strictly behind their upstream.
 * `git fetch . src:dst` only fast-forwards and refuses branches checked out in
 * any worktree, so diverged or in-use branches are left untouched.
 */
async function fastForwardBehindBranches(cwd: string): Promise<void> {
  const { code, stdout } = await spawnGit(
    ['for-each-ref', '--format=%(refname)%09%(upstream)%09%(upstream:track)', 'refs/heads'],
    cwd,
  )
  if (code !== 0) return
  for (const line of stdout.split('\n')) {
    const [ref, upstream, track] = line.split('\t')
    if (!ref || !upstream || !/^\[behind \d+\]$/.test(track ?? '')) continue
    await spawnGit(['fetch', '--quiet', '.', `${upstream}:${ref}`], cwd)
  }
}

/** Absolute path to the .git directory for a repository. */
export async function gitDir(cwd = repoRoot): Promise<string> {
  const out = await gitOrThrow(['rev-parse', '--absolute-git-dir'], cwd)
  return out.trim()
}

// Worktree types shared by status, file actions, and preview stash.
export type WorkTreeEntry = {
  mark: string
  path: string
  added?: number
  deleted?: number
  binary?: boolean
}

export type WorkTreeSummary = {
  staged: WorkTreeEntry[]
  unstaged: WorkTreeEntry[]
  untracked: WorkTreeEntry[]
}

// Preview stash.
/** Message marker for `git stash push -m …` created by dumbgit preview toggle (not user stash). */
export const DUMBGIT_PREVIEW_STASH_MSG = 'dumbgit-preview-stash'

export type PreviewStashEntry = {
  ref: string
  baseSha: string
  subject: string
  /** Committer date, ISO 8601. */
  date: string
}

export type PreviewStashUi = {
  /** Dumbgit-owned stash entries; user stashes are intentionally ignored. */
  stashes: PreviewStashEntry[]
}

async function dumbgitPreviewStashes(cwd = repoRoot): Promise<PreviewStashEntry[]> {
  const r = await spawnGit(['stash', 'list', '--format=%gd%x1f%gs%x1f%cI'], cwd)
  if (r.code !== 0) return []
  const marker = DUMBGIT_PREVIEW_STASH_MSG
  const out: PreviewStashEntry[] = []
  for (const line of r.stdout.split('\n')) {
    const t = line.trim()
    if (!t) continue
    const [ref = '', subject = '', date = ''] = t.split('\x1f')
    if (!ref || !subject.includes(marker)) continue
    const base = await spawnGit(['rev-parse', `${ref}^1`], cwd)
    if (base.code !== 0) continue
    out.push({ ref, baseSha: base.stdout.trim(), subject, date })
  }
  return out
}

async function findDumbgitPreviewStash(
  ref?: string,
  cwd = repoRoot,
): Promise<PreviewStashEntry | null> {
  const stashes = await dumbgitPreviewStashes(cwd)
  if (!ref) return stashes[0] ?? null
  return stashes.find((s) => s.ref === ref) ?? null
}

/** Whether a dumbgit preview stash exists (`git stash list`). */
export async function previewStashUiState(cwd = repoRoot): Promise<PreviewStashUi> {
  return { stashes: await dumbgitPreviewStashes(cwd) }
}

async function applyAndDropPreviewStash(
  stash: PreviewStashEntry,
  cwd = repoRoot,
): Promise<{ ok: true } | { ok: false; stderr: string }> {
  const applied = await spawnGit(['stash', 'apply', '--index', stash.ref], cwd)
  if (applied.code !== 0) {
    return {
      ok: false,
      stderr:
        applied.stderr.trim() ||
        applied.stdout.trim() ||
        `git stash apply failed (${applied.code})`,
    }
  }
  const dropped = await spawnGit(['stash', 'drop', stash.ref], cwd)
  if (dropped.code !== 0) {
    return {
      ok: false,
      stderr:
        dropped.stderr.trim() ||
        `restored stash but failed to drop ${stash.ref}: ${dropped.code}`,
    }
  }
  return { ok: true }
}

/**
 * Toggle: stash WIP (+ untracked) behind app marker, or apply+drop latest matching stash when clean.
 */
export async function togglePreviewStash(cwd = repoRoot): Promise<
  { ok: true } | { ok: false; stderr: string }
> {
  const wt = await workTreeSummary(cwd)
  const dirty =
    wt.staged.length > 0 ||
    wt.unstaged.length > 0 ||
    wt.untracked.length > 0

  if (dirty) {
    const r = await spawnGit([
      'stash',
      'push',
      '-u',
      '-m',
      DUMBGIT_PREVIEW_STASH_MSG,
    ], cwd)
    if (r.code !== 0) {
      return {
        ok: false,
        stderr: r.stderr.trim() || r.stdout.trim() || `git stash push failed (${r.code})`,
      }
    }
    return { ok: true }
  }

  const stash = await findDumbgitPreviewStash(undefined, cwd)
  if (stash) return applyAndDropPreviewStash(stash, cwd)

  return { ok: false, stderr: 'nothing to stash or restore' }
}

export async function restorePreviewStash(ref?: string, cwd = repoRoot): Promise<
  { ok: true } | { ok: false; stderr: string }
> {
  const stash = await findDumbgitPreviewStash(ref, cwd)
  if (!stash) return { ok: false, stderr: 'no dumbgit preview stash to restore' }
  return applyAndDropPreviewStash(stash, cwd)
}

export async function dropPreviewStash(ref?: string, cwd = repoRoot): Promise<
  { ok: true } | { ok: false; stderr: string }
> {
  const stash = await findDumbgitPreviewStash(ref, cwd)
  if (!stash) return { ok: false, stderr: 'no dumbgit preview stash to drop' }
  const r = await spawnGit(['stash', 'drop', stash.ref], cwd)
  if (r.code !== 0) {
    return {
      ok: false,
      stderr: r.stderr.trim() || `git stash drop failed (${r.code})`,
    }
  }
  return { ok: true }
}

/** Stashes store tracked changes against parent 1 and untracked files in parent 3. */
async function stashDiffCommands(ref: string, cwd: string): Promise<string[][]> {
  const commands = [['diff', '--no-color', `${ref}^1`, ref]]
  const untracked = await spawnGit(['rev-parse', '--verify', `${ref}^3`], cwd)
  if (untracked.code === 0) {
    commands.push(['show', '--root', '--format=', '--no-color', untracked.stdout.trim()])
  }
  return commands
}

export async function stashSummary(
  ref: string,
  cwd = repoRoot,
): Promise<{ ok: true; value: CommitSummary } | { ok: false; stderr: string }> {
  const stash = await findDumbgitPreviewStash(ref, cwd)
  if (!stash) return { ok: false, stderr: 'stash not found' }
  const meta = await spawnGit(['log', '-1', '--format=%an%n%aI', stash.ref], cwd)
  if (meta.code !== 0) {
    return { ok: false, stderr: meta.stderr.trim() || `git log failed (${meta.code})` }
  }
  const [author = 'git stash', date = ''] = meta.stdout.trimEnd().split('\n')
  const files: CommitFile[] = []
  for (const command of await stashDiffCommands(stash.ref, cwd)) {
    const names = await spawnGit([...command, '--name-status'], cwd)
    if (names.code !== 0) {
      return { ok: false, stderr: names.stderr.trim() || `stash diff failed (${names.code})` }
    }
    const numstat = await spawnGit([...command, '--numstat'], cwd)
    if (numstat.code !== 0) {
      return { ok: false, stderr: numstat.stderr.trim() || `stash diff failed (${numstat.code})` }
    }
    files.push(...mergeNumstat(parseShowNameStatus(names.stdout), parseNumstat(numstat.stdout)))
  }
  return {
    ok: true,
    value: {
      subject: stash.subject,
      body: '',
      author,
      date,
      tags: [],
      files,
    },
  }
}

export async function stashFilePatch(
  ref: string,
  displayPath: string,
  files?: CommitFile[],
  cwd = repoRoot,
): Promise<FilePatchResult> {
  const stash = await findDumbgitPreviewStash(ref, cwd)
  if (!stash) return { ok: false, stderr: 'stash not found' }
  if (!files) {
    const summary = await stashSummary(ref, cwd)
    if (!summary.ok) return summary
    files = summary.value.files
  }
  const file = files.find((f) => f.path === displayPath)
  if (!file) return { ok: false, stderr: 'path not in stash file list' }

  const deleted = file.status === 'D'
  const image = await imagePreview(gitDiffPath(displayPath),
    deleted ? [`${stash.ref}^1`] : [stash.ref, `${stash.ref}^3`], cwd, deleted)
  if (image) return { ok: true, patch: '', image }

  // Include both sides of a rename so Git preserves the rename in the patch.
  const paths = file.status.startsWith('R') ? displayPath.split(' → ') : [displayPath]
  const patches: string[] = []
  for (const command of await stashDiffCommands(stash.ref, cwd)) {
    const patch = await spawnGit([
      ...command, '--patch', '--', ...paths.map((p) => `:(literal)${p}`),
    ], cwd)
    if (patch.code !== 0) {
      return { ok: false, stderr: patch.stderr.trim() || `stash diff failed (${patch.code})` }
    }
    if (patch.stdout.trim()) patches.push(patch.stdout.trimEnd())
  }
  return { ok: true, patch: patches.join('\n') }
}

// Worktree status and file actions.
function parseNameStatus(stdout: string): WorkTreeEntry[] {
  const entries: WorkTreeEntry[] = []
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue
    const tabs = line.split('\t')
    const mark = tabs[0] ?? ''
    if (tabs.length === 2) {
      entries.push({ mark, path: tabs[1] })
    } else if (tabs.length >= 3) {
      entries.push({ mark, path: `${tabs[1]} → ${tabs[2]}` })
    }
  }
  return entries
}

/** Files changed in the working tree (not yet reflected in `git log`). */
export async function workTreeSummary(cwd = repoRoot): Promise<WorkTreeSummary> {
  const [stagedR, unstagedR, stagedNumsR, unstagedNumsR] = await Promise.all([
    spawnGit(['diff', '--cached', '--name-status'], cwd),
    spawnGit(['diff', '--name-status'], cwd),
    spawnGit(['diff', '--cached', '--numstat'], cwd),
    spawnGit(['diff', '--numstat'], cwd),
  ])
  let staged = stagedR.code === 0 ? parseNameStatus(stagedR.stdout) : []
  let unstaged = unstagedR.code === 0 ? parseNameStatus(unstagedR.stdout) : []
  if (stagedNumsR.code === 0) {
    staged = mergeNumstat(staged, parseNumstat(stagedNumsR.stdout))
  }
  if (unstagedNumsR.code === 0) {
    unstaged = mergeNumstat(unstaged, parseNumstat(unstagedNumsR.stdout))
  }

  const ut = await spawnGit(
    ['ls-files', '--others', '--exclude-standard'],
    cwd,
  )
  const untracked =
    ut.code === 0
      ? ut.stdout
          .split('\n')
          .filter(Boolean)
          .map((fp) => ({ mark: '??', path: fp }))
      : []

  return { staged, unstaged, untracked }
}

/** Working-tree slice matching `/fragment/worktree` lists (`displayPath` may use `old → new` from rename rows). */
export type WorkTreeChangeKind = 'staged' | 'unstaged' | 'untracked'
export type WorkTreeActionOp = 'stage' | 'unstage' | 'discard'

/** Current path after an `R*` rename (`old → new` → `new`). */
function gitDiffPath(displayPath: string): string {
  const parts = displayPath
    .split(' → ')
    .map((s) => s.trim())
    .filter(Boolean)
  return (parts.length ? parts[parts.length - 1] : displayPath.trim()) ?? ''
}

/** Resolve `relPath` under repo root; rejects `..` escapes; returns POSIX-ish relative path for git argv. */
async function strictRepoRelative(
  relPath: string,
  cwd = repoRoot,
): Promise<string | null> {
  const topR = await spawnGit(['rev-parse', '--show-toplevel'], cwd)
  if (topR.code !== 0) return null
  const top = path.resolve(topR.stdout.trim())
  const joined = path.resolve(top, relPath)
  const rel = path.relative(top, joined)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null
  return rel.split(path.sep).join('/')
}

/** Unified diff for one working-tree file; `displayPath` must match an entry from the matching bucket of `workTreeSummary()`. */
export async function workTreeFilePatch(
  kind: WorkTreeChangeKind,
  displayPath: string,
  cwd = repoRoot,
): Promise<FilePatchResult> {
  const wt = await workTreeSummary(cwd)
  const bucket =
    kind === 'staged' ? wt.staged : kind === 'unstaged' ? wt.unstaged : wt.untracked
  const entry = bucket.find((e) => e.path === displayPath)
  if (!entry) {
    return {
      ok: false,
      stderr: 'path not in current working tree list (try refreshing)',
    }
  }

  const raw = gitDiffPath(displayPath)
  if (!raw) return { ok: false, stderr: 'invalid path' }

  const rel = await strictRepoRelative(raw, cwd)
  if (!rel) return { ok: false, stderr: 'invalid path' }

  const deleted = entry.mark === 'D'
  const refs = kind === 'staged' ? [deleted ? 'HEAD' : ''] : deleted ? [''] : null
  const image = await imagePreview(rel, refs, cwd, deleted)
  if (image) return { ok: true, patch: '', image }

  if (kind === 'untracked') {
    const r = await spawnGit([
      'diff',
      '--no-index',
      '--no-color',
      '--',
      '/dev/null',
      rel,
    ], cwd)
    if (!(r.code === 0 || r.code === 1)) {
      return {
        ok: false,
        stderr: r.stderr.trim() || `git diff failed (${r.code})`,
      }
    }
    const stderrTrim = r.stderr.trim()
    const stdoutTrim = r.stdout.trimEnd()
    if (
      !stdoutTrim &&
      stderrTrim &&
      stderrTrim
        .split('\n')
        .some((ln) => /^(error|fatal)\s*:/i.test(ln.trim()))
    ) {
      return { ok: false, stderr: stderrTrim }
    }
    return { ok: true, patch: stdoutTrim }
  }

  // Keep both rename paths so Git compares their contents instead of showing an addition.
  const paths = entry.mark.startsWith('R') ? displayPath.split(' → ') : [rel]
  const pathspecs = paths.map((p) => `:(literal)${p}`)
  const args =
    kind === 'staged'
      ? ['diff', '--cached', '--no-color', '--', ...pathspecs]
      : ['diff', '--no-color', '--', ...pathspecs]

  const r = await spawnGit([...args], cwd)
  if (!(r.code === 0 || r.code === 1)) {
    return {
      ok: false,
      stderr: r.stderr.trim() || `git diff failed (${r.code})`,
    }
  }
  return { ok: true, patch: r.stdout.trimEnd() }
}

/** Explicit worktree action from the file detail panel. */
export async function applyWorkTreeAction(
  kind: WorkTreeChangeKind,
  op: WorkTreeActionOp,
  displayPath: string,
  cwd = repoRoot,
): Promise<{ ok: true } | { ok: false; stderr: string }> {
  const wt = await workTreeSummary(cwd)
  const bucket =
    kind === 'staged' ? wt.staged : kind === 'unstaged' ? wt.unstaged : wt.untracked
  if (!bucket.some((e) => e.path === displayPath)) {
    return {
      ok: false,
      stderr: 'path not in current working tree list (try refreshing)',
    }
  }

  const raw = gitDiffPath(displayPath)
  if (!raw) return { ok: false, stderr: 'invalid path' }

  const rel = await strictRepoRelative(raw, cwd)
  if (!rel) return { ok: false, stderr: 'invalid path' }

  if (op === 'stage' && kind === 'staged') {
    return { ok: false, stderr: `${displayPath} is already staged` }
  }
  if (op === 'unstage' && kind !== 'staged') {
    return { ok: false, stderr: `${displayPath} is not staged` }
  }
  if (op === 'discard' && kind === 'staged') {
    return { ok: false, stderr: 'unstage before discarding this file' }
  }

  const args =
    op === 'stage'
      ? ['add', '--', rel]
      : op === 'unstage'
        ? ['restore', '--staged', '--', rel]
        : kind === 'unstaged'
          ? ['restore', '--worktree', '--', rel]
          : ['clean', '-f', '--', rel]

  const r = await spawnGit(args, cwd)
  if (r.code !== 0) {
    return {
      ok: false,
      stderr: r.stderr.trim() || `git ${args[0]} failed (${r.code})`,
    }
  }
  return { ok: true }
}
