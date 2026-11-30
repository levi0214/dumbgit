/** @jsxImportSource hono/jsx */
import { compare, comparisonPatch, comparisonRefs } from './compare'
import { compareColors, CompareReader, CompareView } from './views/compare'
import { Fragment } from 'hono/jsx'
import { Hono, type Context, type Next } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { streamSSE } from 'hono/streaming'
import { realpathSync } from 'node:fs'
import path from 'node:path'
import {
  GitError,
  applyWorkTreeAction,
  checkoutBranch,
  checkoutCommit,
  commitFilePatch,
  commitSummary,
  createBranchAt,
  dropPreviewStash,
  gitDir,
  headInfo,
  logGraphRows,
  previewStashUiState,
  pull,
  push,
  restorePreviewStash,
  spawnGit,
  stashFilePatch,
  stashSummary,
  togglePreviewStash,
  workTreeFilePatch,
  workTreeSummary,
  workspaceRepoFingerprint,
} from './git'
import { initialActivityTime, readLocalActivity, nextActivity, type RepoActivity } from './activity'
import { createIdleExit } from './idle-exit'
import {
  readRepoHistory,
  reorderRepoHistory,
  saveRepoActivities,
} from './history'
import { watchGitRefs } from './watch'
import { GraphFragment, GraphLogFragment, graphCommitIsHead } from './views/graph'
import type { GraphFragmentProps } from './views/graph'
import { DiffPanel, DiffPatchBody, WorkTreeDiffPanel } from './views/diff'
import { Layout } from './views/layout'
import { StatusOob } from './views/status'
import { WorkTreeFragment } from './views/worktree'
import { RepoBar } from './views/repo-bar'
import {
  WorkspaceBoard,
  WorkspaceCommitInspector,
  WorkspacePatch,
  WorkspaceView,
  WorkspaceWorktreeInspector,
  type WorkspaceRepoSnapshot,
  workspaceSafeRepoText,
} from './views/workspace'

const LISTEN_HOST = '127.0.0.1'
/** Plain-text probe body for humans / curl. */
const HEALTH_BODY = 'dumbgit ok'

/** The single Workspace controller always owns one stable local port. */
const DEFAULT_PORT = 7777

/** Initial / expanded `git log -n` depth (lanes are laid out over the whole window, so every expansion re-fetches and re-renders the full graph). */
const GRAPH_COMMIT_DEFAULT = 50
const GRAPH_COMMIT_STEP = 50
const GRAPH_COMMIT_MAX = 500
const WORKSPACE_COMMIT_DEFAULT = 5
const WORKSPACE_COMMIT_MAX = 10

/** After last `/events` client leaves (or boot with none), exit. */
const IDLE_EXIT_GRACE_MS_DEFAULT = 8 * 60 * 60_000

function clampGraphCommitLimit(n: number): number {
  if (!Number.isFinite(n)) return GRAPH_COMMIT_DEFAULT
  const floored = Math.floor(n)
  return Math.min(GRAPH_COMMIT_MAX, Math.max(10, floored))
}

function parseServerArgv(): {
  /** null = use the single default port; number = explicit development override. */
  port: number | null
  open: boolean
  idleExit: boolean
  idleGraceMs: number
} {
  let port: number | null = null
  let open = false
  let idleExit = true
  let idleGraceMs = IDLE_EXIT_GRACE_MS_DEFAULT
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i]
    if (a === '--open') {
      open = true
      continue
    }
    if (a === '--no-idle-exit') {
      idleExit = false
      continue
    }
    if (a === '--idle-grace-ms') {
      const n = Number(process.argv[++i])
      if (!Number.isFinite(n) || n < 1) {
        console.error(`dumbgit: bad --idle-grace-ms value`)
        process.exit(2)
      }
      idleGraceMs = Math.floor(n)
      continue
    }
    if (a === '--port') {
      const n = Number(process.argv[++i])
      if (!Number.isFinite(n) || n < 1 || n > 65535) {
        console.error(`dumbgit: bad --port value`)
        process.exit(2)
      }
      port = Math.floor(n)
      continue
    }
    if (!a || a.startsWith('-')) continue
  }
  return { port, open, idleExit, idleGraceMs }
}

const BOOT = parseServerArgv()

/** The branch "vs …" compares against; Compare itself defaults to main. */
async function localDefaultBranch(repoPath: string): Promise<string | undefined> {
  for (const name of ['main', 'master']) {
    const r = await spawnGit(['show-ref', '--verify', '--quiet', `refs/heads/${name}`], repoPath)
    if (r.code === 0) return name
  }
  return undefined
}

async function loadGraph(
  repoPath: string,
  limit?: number,
): Promise<GraphFragmentProps> {
  const graphCommitLimit = clampGraphCommitLimit(limit ?? GRAPH_COMMIT_DEFAULT)
  try {
    const [head, rows, worktree, previewStash, defaultBranch] = await Promise.all([
      headInfo(repoPath),
      logGraphRows(graphCommitLimit, repoPath),
      workTreeSummary(repoPath),
      previewStashUiState(repoPath),
      localDefaultBranch(repoPath),
    ])
    const commitRows = rows.length
    const graphNextLimit = Math.min(
      graphCommitLimit + GRAPH_COMMIT_STEP,
      GRAPH_COMMIT_MAX,
    )
    return {
      ok: true,
      head,
      rows,
      worktree,
      previewStash,
      defaultBranch,
      repoPath,
      serverPid: process.pid,
      graphCommitLimit,
      graphNextLimit,
      showLoadMore:
        commitRows >= graphCommitLimit &&
        commitRows > 0 &&
        graphCommitLimit < GRAPH_COMMIT_MAX,
    }
  } catch (e) {
    return {
      ok: false,
      stderr:
        e instanceof GitError
          ? e.message
          : e instanceof Error
            ? e.message
            : String(e),
      repoPath,
      serverPid: process.pid,
    }
  }
}

type WorkspaceRepoSource = {
  repoPath: string
  revision?: number
  activity?: RepoActivity
}

function clampWorkspaceCommitLimit(raw?: string): number {
  return Number.parseInt(raw ?? '', 10) === WORKSPACE_COMMIT_MAX
    ? WORKSPACE_COMMIT_MAX
    : WORKSPACE_COMMIT_DEFAULT
}

async function syncRepoWatchers(): Promise<void> {
  const known = new Set(readRepoHistory().map((entry) => entry.repoPath))
  for (const [repoPath, close] of state.repoWatchers) {
    if (known.has(repoPath)) continue
    close()
    state.repoWatchers.delete(repoPath)
  }
  await Promise.all(
    [...known].map(async (repoPath) => {
      if (state.repoWatchers.has(repoPath)) return
      try {
        const watchedDir = await gitDir(repoPath)
        state.repoWatchers.set(
          repoPath,
          watchGitRefs(watchedDir, () => bumpGitChange(repoPath)),
        )
      } catch {
        // The card's normal Git read reports unavailable repositories.
      }
    }),
  )
}

async function discoverWorkspaceRepos(): Promise<WorkspaceRepoSource[]> {
  const repos = readRepoHistory().map((entry) => ({
    repoPath: entry.repoPath,
    activity: entry.activity,
    revision: state.repoRevisions.get(entry.repoPath),
  }))
  await syncRepoWatchers()
  return repos
}

async function loadWorkspace(
  limit: number,
  options: {
    forceRefresh?: boolean
  } = {},
): Promise<WorkspaceRepoSnapshot[]> {
  const repos = await discoverWorkspaceRepos()
  const activities = new Map<string, RepoActivity>()
  const snapshots = await Promise.all(
    repos.map(async (source): Promise<WorkspaceRepoSnapshot> => {
      const cached = state.workspaceSnapshots.get(source.repoPath)

      let fingerprint: string | undefined
      try {
        fingerprint = await workspaceRepoFingerprint(source.repoPath)
      } catch {
        // Fall through to the full read so its existing error UI is used.
      }
      let lastActiveAt = source.activity?.lastActiveAt ?? 0
      if (fingerprint !== undefined) {
        try {
          const token = await readLocalActivity(source.repoPath, fingerprint)
          const initial = source.activity ? 0 : await initialActivityTime(source.repoPath, fingerprint)
          const activity = nextActivity(source.activity, token, initial)
          activities.set(source.repoPath, activity)
          lastActiveAt = activity.lastActiveAt
        } catch { /* An unavailable repository must not look newly active. */ }
      }
      if (
        !options.forceRefresh &&
        cached?.limit === limit &&
        cached.revision === source.revision &&
        cached.fingerprint === fingerprint &&
        cached.snapshot.ok
      ) {
        return {
          ...cached.snapshot,
          lastActiveAt,
          repoPath: source.repoPath,
        }
      }

      let snapshot: WorkspaceRepoSnapshot
      try {
        const [head, rows, worktree] = await Promise.all([
          headInfo(source.repoPath),
          logGraphRows(limit, source.repoPath),
          workTreeSummary(source.repoPath),
        ])
        snapshot = {
          ok: true,
          repoPath: source.repoPath,
          head,
          rows,
          worktree,
        }
      } catch (error) {
        snapshot = {
          ok: false,
          repoPath: source.repoPath,
          stderr: error instanceof Error ? error.message : String(error),
        }
      }
      snapshot.lastActiveAt = lastActiveAt
      state.workspaceSnapshots.set(source.repoPath, {
        limit,
        snapshot,
        revision: source.revision,
        fingerprint,
      })
      return snapshot
    }),
  )
  saveRepoActivities(activities)
  return snapshots
}

/**
 * Pinned to globalThis so `bun --hot` reloads keep the watcher, the server
 * handle, and the bound port across module re-evaluation.
 */
type DumbgitState = {
  lastChange: number
  /** SSE waiters woken by `bumpGitChange` (replaces 100ms polling). */
  changeWaiters: Set<() => void>
  /** Snapshot cache keyed by repo path; refreshed on git change. */
  workspaceSnapshots: Map<
    string,
    {
      limit: number
      snapshot: WorkspaceRepoSnapshot
      revision?: number
      fingerprint?: string
    }
  >
  repoWatchers: Map<string, () => void>
  repoRevisions: Map<string, number>
  server?: ReturnType<typeof Bun.serve>
  listenPort?: number
}
const G = globalThis as { __dumbgit?: DumbgitState }
if (!G.__dumbgit) {
  G.__dumbgit = {
    lastChange: Date.now(),
    changeWaiters: new Set(),
    workspaceSnapshots: new Map(),
    repoWatchers: new Map(),
    repoRevisions: new Map(),
  }
}
const state = G.__dumbgit
if (!state.changeWaiters) state.changeWaiters = new Set()
if (!state.workspaceSnapshots) state.workspaceSnapshots = new Map()
if (!state.repoWatchers) state.repoWatchers = new Map()
if (!state.repoRevisions) state.repoRevisions = new Map()

/** Record a refs change and wake every idle `/events` stream. */
function bumpGitChange(repoPath?: string) {
  state.lastChange = Date.now()
  if (repoPath) state.repoRevisions.set(repoPath, state.lastChange)
  for (const wake of state.changeWaiters) wake()
}

/**
 * Resolve when `state.lastChange` advances past `after`, or when `isDone`.
 * No timers while idle — avoids per-tab 10Hz `setTimeout` churn that grew
 * the JS heap over multi-day runs.
 */
function waitForGitChange(
  after: number,
  opts: { isDone: () => boolean; signal: AbortSignal },
): Promise<'change' | 'done'> {
  if (opts.isDone()) return Promise.resolve('done')
  if (state.lastChange > after) return Promise.resolve('change')

  return new Promise((resolve) => {
    let settled = false
    const finish = (result: 'change' | 'done') => {
      if (settled) return
      settled = true
      state.changeWaiters.delete(wake)
      opts.signal.removeEventListener('abort', onAbort)
      resolve(result)
    }
    const wake = () =>
      finish(state.lastChange > after ? 'change' : 'done')
    const onAbort = () => finish('done')
    state.changeWaiters.add(wake)
    opts.signal.addEventListener('abort', onAbort)
    // Close the notify→register race.
    if (opts.isDone()) {
      finish('done')
      return
    }
    if (state.lastChange > after) finish('change')
  })
}

/** Cached on state to survive `bun --watch` reloads. */
async function listenPort(): Promise<number> {
  if (state.listenPort !== undefined) return state.listenPort
  return (state.listenPort = BOOT.port ?? DEFAULT_PORT)
}

const idle = BOOT.idleExit
  ? createIdleExit({
      graceMs: BOOT.idleGraceMs,
      onIdle: () => {
        console.log('dumbgit: idle exit (no SSE clients)')
        process.exit(0)
      },
    })
  : null

type AppEnv = {
  Variables: {
    repoPath: string
  }
}

export const app = new Hono<AppEnv>()

/** Keep public pages from reaching the local controller via CSRF/DNS rebinding. */
app.use('*', async (c, next) => {
  const url = new URL(c.req.url)
  const port = Number(url.port || 80)
  const expectedPort = state.listenPort ?? BOOT.port ?? DEFAULT_PORT
  if (
    url.protocol !== 'http:' ||
    (url.hostname !== LISTEN_HOST && url.hostname !== 'localhost') ||
    port !== expectedPort
  ) {
    return c.text('invalid local host', 403)
  }

  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)
  if (!safeMethod && c.req.header('origin') !== url.origin) {
    return c.text('cross-origin request blocked', 403)
  }

  await next()
})

app.get('/healthz', (c) => c.text(`${HEALTH_BODY}\n`))

/** Launcher finds the controller and its PID here. */
app.get('/healthz.json', (c) => {
  c.header('Cache-Control', 'no-store')
  const port = state.listenPort
  if (port === undefined) {
    return c.json({ ok: false, error: 'not_ready' }, 503)
  }
  return c.json({
    ok: true,
    name: 'dumbgit',
    kind: 'workspace',
    pid: process.pid,
    port,
  })
})

function resolveWorkspaceRepo(raw?: string): string | null {
  if (!raw) return null
  try {
    const repoPath = realpathSync(raw)
    const entry = readRepoHistory().find(
      (candidate) => candidate.repoPath === repoPath,
    )
    if (!entry) return null
    return repoPath
  } catch {
    return null
  }
}

/** Reuse whatever depth the Workspace last cached so the bar never forces a full re-read. */
async function loadRepoBarRepos(): Promise<WorkspaceRepoSnapshot[]> {
  const cachedLimit = state.workspaceSnapshots.values().next().value?.limit
  return loadWorkspace(cachedLimit ?? WORKSPACE_COMMIT_DEFAULT)
}

async function renderWorkspace(c: Context) {
  c.header('Cache-Control', 'no-store')
  const limit = clampWorkspaceCommitLimit(c.req.query('limit'))
  const repos = await loadWorkspace(limit, { forceRefresh: true })
  return c.html(
    <Layout title="dumbgit">
      <WorkspaceView repos={repos} limit={limit} />
    </Layout>,
    200,
  )
}

app.get('/', renderWorkspace)

app.get('/repo', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repoPath = resolveWorkspaceRepo(c.req.query('repo'))
  if (!repoPath) return c.redirect('/')
  const [graph, barRepos] = await Promise.all([loadGraph(repoPath), loadRepoBarRepos()])
  // Open on the HEAD commit so the reader starts with the latest change, not an empty panel.
  const headSha = graph.ok
    ? graph.rows.find((r) => graphCommitIsHead(r.row.decorateRaw))?.row.shaFull
    : undefined
  const headSummary = headSha
    ? await commitSummary(headSha, { includeTags: true }, repoPath)
    : undefined
  return c.html(
    <Layout title={`dumbgit: ${path.basename(repoPath)}`} repoPath={repoPath}>
      <div class="page">
        <RepoBar repoPath={repoPath} repos={barRepos} />
        <div id="status" class="status-slot"></div>
        <div class="main-grid">
          <GraphFragment {...graph} />
          <div
            class="main-resizer"
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize · double-click to reset"
          ></div>
          {headSha && headSummary?.ok ? (
            <DiffPanel state="summary" sha={headSha} summary={headSummary.value} />
          ) : (
            <DiffPanel state="empty" />
          )}
        </div>
      </div>
    </Layout>,
    200,
  )
})

app.get('/compare/colors', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repo = resolveWorkspaceRepo(c.req.query('repo'))
  if (!repo) return c.json([], 404)
  try {
    const file = { status: '', path: c.req.query('file') ?? '', oldPath: c.req.query('oldPath') }
    const patch = await comparisonPatch(repo, c.req.query('base') ?? '', c.req.query('target') ?? '', file)
    return c.json(compareColors(patch, file))
  } catch {
    return c.json([], 400)
  }
})

app.get('/compare', async (c) => {
  c.header('Cache-Control', 'no-store')
  c.header('Vary', 'HX-Request, HX-Target, HX-History-Restore-Request')
  const repo = resolveWorkspaceRepo(c.req.query('repo'))
  if (!repo) return c.redirect('/')
  const scope = c.req.query('scope') ?? ''
  const preferenceKey = 'compare-' + Bun.hash(repo).toString(16)
  let previous: { base: string; target: string } | undefined
  try {
    const saved = JSON.parse(getCookie(c, preferenceKey) ?? 'null')
    if (typeof saved?.base === 'string' && typeof saved?.target === 'string') previous = saved
  } catch {}
  let result
  let error: string | undefined
  try {
    result = await compare(repo, { base: c.req.query('base'), target: c.req.query('target'), scope, file: c.req.query('file'), previous })
    setCookie(c, preferenceKey, JSON.stringify({ base: result.base, target: result.target }), {
      path: '/compare', maxAge: 365 * 24 * 60 * 60, httpOnly: true, sameSite: 'Strict',
    })
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not load comparison'
    result = { refs: await comparisonRefs(repo).catch(() => []), base: c.req.query('base') ?? 'refs/heads/main', target: c.req.query('target') ?? 'HEAD', files: [], patch: '' }
  }
  const props = { repo, name: path.basename(repo), scope, result, error }
  // File links retain their normal URL for reloads, history misses and new tabs.
  if (c.req.header('HX-Request') === 'true' && c.req.header('HX-Target') === 'compare-reader'
      && c.req.header('HX-History-Restore-Request') !== 'true') {
    return c.html(<CompareReader {...props} />)
  }
  const barRepos = await loadRepoBarRepos()
  return c.html(
    <Layout title={`Compare · ${props.name}`}>
      <div class="compare-shell">
        <RepoBar repoPath={repo} repos={barRepos} />
        <CompareView {...props} />
      </div>
    </Layout>,
  )
})

app.get('/workspace', (c) => {
  const query = c.req.url.split('?')[1]
  return c.redirect(query ? `/?${query}` : '/')
})

app.get('/fragment/workspace', async (c) => {
  c.header('Cache-Control', 'no-store')
  const limit = clampWorkspaceCommitLimit(c.req.query('limit'))
  const repos = await loadWorkspace(limit)
  return c.html(
    <WorkspaceBoard repos={repos} limit={limit} />,
    200,
  )
})

app.post('/workspace/repo/reorder', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ ok: false, error: 'invalid_json' }, 400)
  }
  const repoPaths =
    body &&
    typeof body === 'object' &&
    'repos' in body &&
    Array.isArray(body.repos)
      ? body.repos
      : null
  if (
    !repoPaths ||
    repoPaths.some((repoPath) => typeof repoPath !== 'string')
  ) {
    return c.json({ ok: false, error: 'invalid_repositories' }, 400)
  }

  const ordered = [...new Set(repoPaths as string[])]
  const known = new Set(readRepoHistory().map((repo) => repo.repoPath))
  if (ordered.some((repoPath) => !known.has(repoPath))) {
    return c.json({ ok: false, error: 'unknown_repository' }, 400)
  }
  reorderRepoHistory(ordered)
  return c.body(null, 204)
})

app.get('/workspace/commit', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repoPath = resolveWorkspaceRepo(c.req.query('repo'))
  const sha = c.req.query('sha') ?? ''
  if (!repoPath || !/^[a-f0-9]{7,40}$/i.test(sha)) {
    return c.html(
      <WorkspaceCommitInspector
        repoPath={repoPath ?? c.req.query('repo') ?? 'unknown'}
        sha={sha || 'invalid'}
        summary={{ ok: false, stderr: 'missing or invalid repo/commit' }}
      />,
      200,
    )
  }
  const summary = await commitSummary(
    sha,
    { includeTags: true },
    repoPath,
  )
  return c.html(
    <WorkspaceCommitInspector
      repoPath={repoPath}
      sha={sha}
      summary={summary}
    />,
    200,
  )
})

app.get('/workspace/commit/file', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repoPath = resolveWorkspaceRepo(c.req.query('repo'))
  const sha = c.req.query('sha') ?? ''
  const filePath = c.req.query('path') ?? ''
  if (
    !repoPath ||
    !/^[a-f0-9]{7,40}$/i.test(sha) ||
    !filePath
  ) {
    return c.html(
      <pre class="diff-body diff-patch-error">
        missing or invalid repo/commit/path
      </pre>,
      200,
    )
  }
  const summary = await commitSummary(sha, {}, repoPath)
  if (!summary.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">
        {workspaceSafeRepoText(summary.stderr, repoPath)}
      </pre>,
      200,
    )
  }
  const patch = await commitFilePatch(
    sha,
    filePath,
    summary.value.files,
    repoPath,
  )
  if (!patch.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">
        {workspaceSafeRepoText(patch.stderr, repoPath)}
      </pre>,
      200,
    )
  }
  return c.html(<WorkspacePatch patch={patch.patch} path={filePath} image={patch.image} />, 200)
})

app.get('/workspace/worktree', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repoPath = resolveWorkspaceRepo(c.req.query('repo'))
  if (!repoPath) {
    return c.html(
      <WorkspaceCommitInspector
        repoPath={c.req.query('repo') ?? 'unknown'}
        sha="worktree"
        summary={{ ok: false, stderr: 'missing or invalid repository' }}
      />,
      200,
    )
  }
  const worktree = await workTreeSummary(repoPath)
  return c.html(
    <WorkspaceWorktreeInspector
      repoPath={repoPath}
      worktree={worktree}
    />,
    200,
  )
})

app.get('/workspace/worktree/file', async (c) => {
  c.header('Cache-Control', 'no-store')
  const repoPath = resolveWorkspaceRepo(c.req.query('repo'))
  const kind = c.req.query('kind')
  const filePath = c.req.query('path') ?? ''
  if (
    !repoPath ||
    (kind !== 'staged' && kind !== 'unstaged' && kind !== 'untracked') ||
    !filePath
  ) {
    return c.html(
      <pre class="diff-body diff-patch-error">
        missing or invalid repo/kind/path
      </pre>,
      200,
    )
  }
  const patch = await workTreeFilePatch(kind, filePath, repoPath)
  if (!patch.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">
        {workspaceSafeRepoText(patch.stderr, repoPath)}
      </pre>,
      200,
    )
  }
  return c.html(<WorkspacePatch patch={patch.patch} path={filePath} image={patch.image} />, 200)
})

async function requireWorkspaceRepo(c: Context<AppEnv>, next: Next) {
  let rawRepo = c.req.query('repo')
  if (!rawRepo && c.req.method === 'POST') {
    try {
      const body = await c.req.parseBody()
      if (typeof body.repo === 'string') rawRepo = body.repo
    } catch {
      // Invalid request bodies fail through the normal missing-repository path.
    }
  }
  const repoPath = resolveWorkspaceRepo(rawRepo)
  if (!repoPath) return c.text('missing or unknown repository', 400)
  c.set('repoPath', repoPath)
  await next()
}

app.use('/fragment/graph', requireWorkspaceRepo)
app.use('/fragment/graph/*', requireWorkspaceRepo)
app.use('/fragment/worktree', requireWorkspaceRepo)
app.use('/fragment/repo-bar', requireWorkspaceRepo)
app.use('/api/*', requireWorkspaceRepo)

app.get('/fragment/graph/log', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const q = c.req.query('limit')
  const parsed = q !== undefined ? Number.parseInt(q, 10) : NaN
  const graphCommitLimit = clampGraphCommitLimit(
    Number.isFinite(parsed) ? parsed : GRAPH_COMMIT_DEFAULT,
  )
  try {
    const [head, rows, previewStash] = await Promise.all([
      headInfo(repoPath),
      logGraphRows(graphCommitLimit, repoPath),
      previewStashUiState(repoPath),
    ])
    const graphNextLimit = Math.min(
      graphCommitLimit + GRAPH_COMMIT_STEP,
      GRAPH_COMMIT_MAX,
    )
    return c.html(
      <GraphLogFragment
        head={head}
        rows={rows}
        repoPath={repoPath}
        previewStash={previewStash}
        graphCommitLimit={graphCommitLimit}
        graphNextLimit={graphNextLimit}
        showLoadMore={
          rows.length >= graphCommitLimit &&
          rows.length > 0 &&
          graphCommitLimit < GRAPH_COMMIT_MAX
        }
      />,
    )
  } catch (e) {
    const message =
      e instanceof GitError
        ? e.message
        : e instanceof Error
          ? e.message
          : String(e)
    return c.text(message, 500)
  }
})

app.get('/fragment/graph', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const q = c.req.query('limit')
  const parsed = q !== undefined ? Number.parseInt(q, 10) : NaN
  const graph = await loadGraph(
    repoPath,
    Number.isFinite(parsed) ? parsed : undefined,
  )
  return c.html(<GraphFragment {...graph} />, 200)
})

app.get('/fragment/repo-bar', async (c) => {
  c.header('Cache-Control', 'no-store')
  return c.html(<RepoBar repoPath={c.get('repoPath')} repos={await loadRepoBarRepos()} />)
})

app.get('/fragment/worktree', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const wt = await workTreeSummary(repoPath)
  const head = await headInfo(repoPath)
  const previewStash = await previewStashUiState(repoPath)
  return c.html(
    <WorkTreeFragment
      {...wt}
      currentSha={head.sha}
      previewStash={previewStash}
      repoPath={repoPath}
    />,
    200,
  )
})

app.get('/api/worktree/file', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const kind = c.req.query('kind')
  const filePath = c.req.query('path') ?? ''
  if (
    (kind !== 'staged' && kind !== 'unstaged' && kind !== 'untracked') ||
    !filePath
  ) {
    return c.html(
      <WorkTreeDiffPanel ok={false} stderr="missing or invalid kind/path" />,
      200,
    )
  }
  const r = await workTreeFilePatch(kind, filePath, repoPath)
  if (!r.ok) {
    return c.html(<WorkTreeDiffPanel ok={false} stderr={r.stderr} />, 200)
  }
  const rel =
    filePath
      .split(' → ')
      .map((s) => s.trim())
      .filter(Boolean)
      .at(-1) ?? filePath.trim()
  const head = await headInfo(repoPath).catch(() => undefined)
  const compareUrl = head
    ? '/compare?' + new URLSearchParams({
        repo: repoPath,
        base: head.kind === 'branch' ? `refs/heads/${head.name}` : 'HEAD',
        target: 'worktree',
        file: rel,
      })
    : undefined
  return c.html(
    <WorkTreeDiffPanel
      ok={true}
      kind={kind}
      displayPath={filePath}
      absolutePath={path.resolve(repoPath, rel)}
      patch={r.patch}
      image={r.image}
      compareUrl={compareUrl}
    />,
    200,
  )
})

app.post('/api/worktree/action', async (c) => {
  const repoPath = c.get('repoPath')
  const kind = c.req.query('kind')
  const op = c.req.query('op')
  const filePath = c.req.query('path') ?? ''
  if (
    (kind !== 'staged' && kind !== 'unstaged' && kind !== 'untracked') ||
    (op !== 'stage' && op !== 'unstage' && op !== 'discard') ||
    !filePath
  ) {
    return c.html(<StatusOob error="missing or invalid worktree action" />, 200)
  }

  const r = await applyWorkTreeAction(kind, op, filePath, repoPath)
  if (!r.ok) {
    return c.html(<StatusOob error={r.stderr} />, 200)
  }

  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} swapOob />
      <DiffPanel state="empty" swapOob />
      <StatusOob />
    </Fragment>,
    200,
  )
})

app.post('/api/worktree/stash-toggle', async (c) => {
  const repoPath = c.get('repoPath')
  const r = await togglePreviewStash(repoPath)
  const next = await loadGraph(repoPath)
  if (!next.ok) {
    return c.html(
      <Fragment>
        <GraphFragment {...next} />
        <StatusOob error={r.ok ? undefined : r.stderr} />
      </Fragment>,
      200,
    )
  }
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <DiffPanel state="empty" swapOob />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/worktree/stash-restore', async (c) => {
  const repoPath = c.get('repoPath')
  const r = await restorePreviewStash(c.req.query('ref'), repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <DiffPanel state="empty" swapOob />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/worktree/stash-drop', async (c) => {
  const repoPath = c.get('repoPath')
  const r = await dropPreviewStash(c.req.query('ref'), repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <DiffPanel state="empty" swapOob />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/checkout/branch', async (c) => {
  const repoPath = c.get('repoPath')
  const name = c.req.query('name')
  if (!name) {
    const graph = await loadGraph(repoPath)
    return c.html(
      <Fragment>
        <GraphFragment {...graph} />
        <StatusOob error="missing branch name" />
      </Fragment>,
      200,
    )
  }
  const r = await checkoutBranch(name, repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/checkout/commit', async (c) => {
  const repoPath = c.get('repoPath')
  const sha = c.req.query('sha')
  if (!sha) {
    const graph = await loadGraph(repoPath)
    return c.html(
      <Fragment>
        <GraphFragment {...graph} />
        <StatusOob error="missing commit sha" />
      </Fragment>,
      200,
    )
  }
  const r = await checkoutCommit(sha, repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.get('/api/commit/:sha', async (c) => {
  const repoPath = c.get('repoPath')
  const sha = c.req.param('sha')
  const r = await commitSummary(sha, { includeTags: true }, repoPath)
  if (!r.ok) {
    return c.html(<DiffPanel state="error" sha={sha} stderr={r.stderr} />, 200)
  }
  return c.html(<DiffPanel state="summary" sha={sha} summary={r.value} />, 200)
})

app.get('/api/commit/:sha/file', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const sha = c.req.param('sha')
  const filePath = c.req.query('path') ?? ''
  if (!filePath) {
    return c.html(
      <pre class="diff-body diff-patch-error">missing file path</pre>,
      200,
    )
  }
  const summary = await commitSummary(sha, {}, repoPath)
  if (!summary.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">{summary.stderr}</pre>,
      200,
    )
  }
  const file = summary.value.files.find((f) => f.path === filePath)
  if (!file) {
    return c.html(
      <pre class="diff-body diff-patch-error">path not in commit file list</pre>,
      200,
    )
  }
  const r = await commitFilePatch(sha, filePath, summary.value.files, repoPath)
  if (!r.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">{r.stderr}</pre>,
      200,
    )
  }
  if (!r.patch.trim() && !r.image) {
    return c.html(
      <pre class="diff-body diff-patch-empty">(no diff)</pre>,
      200,
    )
  }
  return c.html(<DiffPatchBody text={r.patch} path={filePath} image={r.image} />, 200)
})

app.get('/api/stash', async (c) => {
  const repoPath = c.get('repoPath')
  const ref = c.req.query('ref') ?? ''
  if (!ref) {
    return c.html(<DiffPanel state="error" sha="stash" stderr="missing stash ref" />, 200)
  }
  const r = await stashSummary(ref, repoPath)
  if (!r.ok) {
    return c.html(<DiffPanel state="error" sha={ref} stderr={r.stderr} />, 200)
  }
  return c.html(
    <DiffPanel
      state="summary"
      sha={ref}
      summary={r.value}
      fileUrlBase={`/api/stash/file?ref=${encodeURIComponent(ref)}`}
    />,
    200,
  )
})

app.get('/api/stash/file', async (c) => {
  const repoPath = c.get('repoPath')
  c.header('Cache-Control', 'no-store')
  const ref = c.req.query('ref') ?? ''
  const filePath = c.req.query('path') ?? ''
  if (!ref || !filePath) {
    return c.html(
      <pre class="diff-body diff-patch-error">missing stash ref or file path</pre>,
      200,
    )
  }
  const summary = await stashSummary(ref, repoPath)
  if (!summary.ok) {
    return c.html(
      <pre class="diff-body diff-patch-error">{summary.stderr}</pre>,
      200,
    )
  }
  const r = await stashFilePatch(ref, filePath, summary.value.files, repoPath)
  if (!r.ok) {
    return c.html(<pre class="diff-body diff-patch-error">{r.stderr}</pre>, 200)
  }
  return c.html(<DiffPatchBody text={r.patch} path={filePath} image={r.image} />, 200)
})

app.post('/api/branch/create', async (c) => {
  const repoPath = c.get('repoPath')
  const sha = c.req.query('sha') ?? ''
  const body = await c.req.parseBody()
  let name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) {
    name =
      (c.req.header('HX-Prompt') ?? c.req.header('hx-prompt') ?? '').trim()
  }
  if (!sha || !name) {
    const next = await loadGraph(repoPath)
    return c.html(
      <Fragment>
        <GraphFragment {...next} />
        <StatusOob error={!sha ? 'missing commit sha' : 'branch name required'} />
      </Fragment>,
      200,
    )
  }
  const r = await createBranchAt(sha, name, repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/push', async (c) => {
  const repoPath = c.get('repoPath')
  const r = await push(repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.post('/api/pull', async (c) => {
  const repoPath = c.get('repoPath')
  const r = await pull(repoPath)
  const next = await loadGraph(repoPath)
  return c.html(
    <Fragment>
      <GraphFragment {...next} />
      <StatusOob error={r.ok ? undefined : r.stderr} />
    </Fragment>,
    200,
  )
})

app.get('/events', (c) => {
  // Wait/notify SSE is quiet between ref changes. Bun.serve's default
  // idleTimeout (10s) would kill the stream and flash the disconnect overlay.
  state.server?.timeout(c.req.raw, 0)
  c.status(200)
  return streamSSE(c, async (stream) => {
    idle?.clientEnter()
    let lastSent = state.lastChange
    const signal = c.req.raw.signal
    const isDone = () =>
      stream.aborted || stream.closed || signal.aborted

    // Always abort the Hono stream when the client drops (Hono only wires
    // this automatically on Bun 0.x/1.0/1.1).
    const onAbort = () => {
      if (!stream.aborted) stream.abort()
    }
    signal.addEventListener('abort', onAbort)
    stream.onAbort(() => {
      signal.removeEventListener('abort', onAbort)
    })

    try {
      await stream.writeSSE({ event: 'ready', data: String(lastSent) })
      while (!isDone()) {
        const result = await waitForGitChange(lastSent, { isDone, signal })
        if (result === 'done' || isDone()) break
        lastSent = state.lastChange
        await stream.writeSSE({
          event: 'changed',
          data: String(lastSent),
        })
      }
    } finally {
      signal.removeEventListener('abort', onAbort)
      idle?.clientLeave()
    }
  })
})

export async function startServer(): Promise<void> {
  await syncRepoWatchers()
  const port = await listenPort()

  if (state.server) {
    state.server.reload({
      hostname: LISTEN_HOST,
      port,
      fetch: app.fetch,
      // Long-lived /events streams; process lifetime is owned by idle-exit.
      idleTimeout: 0,
    })
    return
  }

  state.server = Bun.serve({
    hostname: LISTEN_HOST,
    port,
    fetch: app.fetch,
    idleTimeout: 0,
  })
  const base = `http://${LISTEN_HOST}:${port}`
  console.log(`dumbgit workspace on ${base}/`)
  if (idle) {
    idle.start()
    console.log(
      `exits after ${Math.round(BOOT.idleGraceMs / 1000)}s with no browser`,
    )
  } else {
    console.log('ctrl-c to quit')
  }
  if (BOOT.open) {
    setTimeout(() => {
      Bun.spawn(['open', base])
    }, 200)
  }
}

if (import.meta.main) await startServer()
