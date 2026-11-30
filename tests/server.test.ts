import { expect, test } from 'bun:test'
import { renderToString } from 'hono/jsx/dom/server'
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { rememberRepo } from '../src/history'
import { app as honoApp } from '../src/index'
import { RepoBar } from '../src/views/repo-bar'

// Error-message assertions below expect git's English wording; the server's
// own git spawns inherit this locale too, so tests pass on any host locale.
process.env.LANG = 'C'
process.env.LC_ALL = 'C'

const LOCAL_ORIGIN = 'http://127.0.0.1:7777'
function request(input: string, init: RequestInit = {}) {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !headers.has('Origin')) {
    headers.set('Origin', LOCAL_ORIGIN)
  }
  return honoApp.request(`${LOCAL_ORIGIN}${input}`, { ...init, headers })
}

function git(cwd: string, args: string[]): string {
  const result = Bun.spawnSync(['git', ...args], {
    cwd,
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.toString())
  }
  return result.stdout.toString().trim()
}

test('rejects non-local hosts and cross-origin mutations', async () => {
  const rebound = await honoApp.request('http://evil.example:7777/healthz')
  expect(rebound.status).toBe(403)

  const crossOrigin = await honoApp.request(
    `${LOCAL_ORIGIN}/workspace/repo/reorder`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ repos: [] }),
    },
  )
  expect(crossOrigin.status).toBe(403)

  const missingOrigin = await honoApp.request(
    `${LOCAL_ORIGIN}/workspace/repo/reorder`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repos: [] }),
    },
  )
  expect(missingOrigin.status).toBe(403)
})

test('Workspace routes repository pages and guards git fragments', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dumbgit-server-'))
  const repoDir = path.join(root, 'example')
  let repo = repoDir
  const historyFile = path.join(root, 'repos.json')
  const previousHistoryFile = process.env.DUMBGIT_HISTORY_FILE

  try {
    process.env.DUMBGIT_HISTORY_FILE = historyFile
    git(root, ['init', '-b', 'main', repoDir])
    repo = realpathSync(repoDir)
    git(repo, ['config', 'user.email', 'server@example.test'])
    git(repo, ['config', 'user.name', 'Server Test'])
    writeFileSync(path.join(repo, 'README.md'), 'example\n')
    git(repo, ['add', 'README.md'])
    git(repo, ['commit', '-m', 'test: initialize repository'])
    rememberRepo(repo)

    const query = `repo=${encodeURIComponent(repo)}`
    const comparison = await request(`/compare?${query}`)
    expect(comparison.status).toBe(200)
    expect(await comparison.text()).toContain('No differences')
    expect((await request('/compare?repo=/unknown')).status).toBe(302)
    const invalidComparison = await request(`/compare?${query}&base=--help`)
    expect(await invalidComparison.text()).toContain('Unknown comparison branch')
    writeFileSync(path.join(repo, 'README.md'), 'changed for compare\n')
    const workingComparison = await request(`/compare?${query}&target=worktree&scope=README.md&file=README.md`, { headers: { 'HX-Request': 'true' } })
    const savedPair = workingComparison.headers.get('set-cookie')!.split(';')[0]!
    const restored = await request(`/compare?${query}`, { headers: { Cookie: savedPair } })
    expect(await restored.text()).toContain('<option value="worktree" selected')
    const explicit = await request(`/compare?${query}&target=HEAD`, { headers: { Cookie: savedPair } })
    expect(await explicit.text()).not.toContain('<option value="worktree" selected')
    const malformed = await request(`/compare?${query}`, { headers: { Cookie: savedPair.split('=')[0] + '=broken' } })
    expect(await malformed.text()).not.toContain('role="alert"')
    const comparisonHtml = await workingComparison.text()
    expect(comparisonHtml).toContain('id="compare-reader"')
    expect(comparisonHtml.replace(/<[^>]*>/g, '')).toContain('changed for compare')
    expect(comparisonHtml).toContain('Changed files · 1')
    expect(comparisonHtml.slice(comparisonHtml.indexOf('<main'), comparisonHtml.indexOf('</main>'))).not.toContain('hx-post=')
    const fileUrl = `/compare?${query}&target=worktree&scope=README.md&file=README.md`
    const readerHeaders = { 'HX-Request': 'true', 'HX-Target': 'compare-reader' }
    const readerResponse = await request(fileUrl, { headers: readerHeaders })
    const readerHtml = await readerResponse.text()
    expect(readerHtml).toStartWith('<section id="compare-reader"')
    expect(readerHtml.replace(/<[^>]*>/g, '')).toContain('changed for compare')
    expect(readerHtml).not.toContain('compare-file-list')
    expect(readerHtml).not.toContain('<script>')
    expect(readerResponse.headers.get('set-cookie')).toBeTruthy()
    expect(await (await request(fileUrl)).text()).toContain('<html')
    const historyRestore = await request(fileUrl, { headers: { ...readerHeaders, 'HX-History-Restore-Request': 'true' } })
    expect(await historyRestore.text()).toContain('compare-file-list')
    const readerError = await request(`${fileUrl}&base=--help`, { headers: readerHeaders })
    expect(await readerError.text()).toContain('role="alert">Unknown comparison branch')
    const colorUrl = readerHtml.match(/data-color-url="([^"]+)"/)![1]!.replaceAll('&amp;', '&')
    const colors = await request(colorUrl)
    expect(colors.status).toBe(200)
    const cells = await colors.json() as { text: string }[]
    expect(cells.map(cell => cell.text)).toEqual(['example', 'changed for compare'])
    expect((await request('/compare/colors?repo=/unknown')).status).toBe(404)
    expect((await request(`/compare/colors?${query}&base=--help&target=worktree&file=README.md`)).status).toBe(400)
    // Working-tree color reads remain fresh; the browser checks their text before applying.
    writeFileSync(path.join(repo, 'README.md'), 'new working content\n')
    const freshCells = await (await request(colorUrl)).json() as { text: string }[]
    expect(freshCells[1]!.text).toBe('new working content')
    writeFileSync(path.join(repo, 'README.md'), 'example\n')
    const workspace = await request('/')
    expect(workspace.status).toBe(200)
    const workspacePage = await workspace.text()
    expect(workspacePage).toContain('<title>dumbgit</title>')
    expect(workspacePage).toContain('var htmx=function()')
    expect(workspacePage).toContain('var EMPTY_DIFF =')
    expect(workspacePage).not.toContain('const EMPTY_DIFF =')
    expect(workspacePage).not.toContain('unpkg.com')
    expect(workspacePage).toContain(`title="${repo}"`)
    expect(workspacePage).not.toContain('/workspace/repo/terminal')

    // A cached dirty/clean snapshot must still age out, then wake on an edit.
    const history = JSON.parse(readFileSync(historyFile, 'utf8'))
    history.repos[0].activity.lastActiveAt = Date.now() - 13 * 60 * 60 * 1000
    writeFileSync(historyFile, JSON.stringify(history))
    const quiet = await (await request('/fragment/workspace')).text()
    expect(quiet).toContain('workspace-repo-inactive')
    writeFileSync(path.join(repo, 'README.md'), 'example\nnew local activity\n')
    const active = await (await request('/fragment/workspace')).text()
    expect(active).not.toContain('workspace-repo-inactive')
    const observedAt = JSON.parse(readFileSync(historyFile, 'utf8')).repos[0].activity.lastActiveAt
    await request('/fragment/workspace')
    expect(JSON.parse(readFileSync(historyFile, 'utf8')).repos[0].activity.lastActiveAt).toBe(observedAt)
    writeFileSync(path.join(repo, 'README.md'), 'example\n')

    const repoPage = await request(`/repo?${query}`)
    expect(repoPage.status).toBe(200)
    const page = await repoPage.text()
    expect(page).toContain(`data-repo="${repo}"`)
    expect(page).toContain('hx-vals=')
    expect(page).toContain('id="repo-bar"')
    expect(page).toContain(`href="/?repo=${encodeURIComponent(repo)}"`)
    expect(page).toContain('Back to workspace')
    expect(page).toContain('aria-current="page"')
    expect(page).toContain('popovertarget="repo-switcher"')

    expect((await request('/fragment/repo-bar')).status).toBe(400)
    const bar = await (await request(`/fragment/repo-bar?${query}`)).text()
    expect(bar).toContain(`href="/repo?repo=${encodeURIComponent(repo)}"`)

    expect((await request('/fragment/graph')).status).toBe(400)
    expect((await request(`/fragment/graph?${query}`)).status).toBe(200)
    const graphLogResponse = await request(
      `/fragment/graph/log?limit=100&${query}`,
    )
    expect(graphLogResponse.status).toBe(200)
    const graphLog = await graphLogResponse.text()
    expect(graphLog).toContain('id="graph-log"')
    expect(graphLog).toContain('data-graph-limit="100"')
    expect(graphLog).not.toContain('class="graph-root"')
    expect(graphLog).not.toContain('id="worktree"')

    const post = (url: string, fields: Record<string, string> = {}) =>
      request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ repo, ...fields }).toString(),
      })

    writeFileSync(path.join(repo, 'README.md'), 'changed\n')
    const worktreeFile = await (
      await request(`/api/worktree/file?${query}&kind=unstaged&path=README.md`)
    ).text()
    const compareHref = worktreeFile.match(/href="(\/compare\?[^"]+)"/)![1]!.replaceAll('&amp;', '&')
    const compareParams = new URL(compareHref, LOCAL_ORIGIN).searchParams
    expect(compareParams.get('repo')).toBe(repo)
    expect(compareParams.get('base')).toBe('refs/heads/main')
    expect(compareParams.get('target')).toBe('worktree')
    expect(compareParams.get('file')).toBe('README.md')
    const linkedComparison = await (await request(compareHref)).text()
    expect(linkedComparison).toContain('id="repo-bar"')
    expect(linkedComparison).toContain('‹ Graph')
    expect(linkedComparison.replace(/<[^>]*>/g, '')).toContain('changed')
    writeFileSync(path.join(repo, 'untracked.txt'), 'brand new file\n')
    const untrackedFile = await (
      await request(`/api/worktree/file?${query}&kind=untracked&path=untracked.txt`)
    ).text()
    const untrackedHref = untrackedFile.match(/href="(\/compare\?[^"]+)"/)![1]!.replaceAll('&amp;', '&')
    const untrackedComparison = await (await request(untrackedHref)).text()
    expect(untrackedComparison).toContain('Changed files · 2')
    expect(untrackedComparison.replace(/<[^>]*>/g, '')).toContain('brand new file')
    // Compare lists the file through a throwaway index; the real one stays as it was.
    expect(git(repo, ['diff', '--cached', '--name-only'])).toBe('')
    expect(git(repo, ['ls-files', '--others'])).toBe('untracked.txt')
    rmSync(path.join(repo, 'untracked.txt'))
    expect(
      (
        await post(
          '/api/worktree/action?op=stage&kind=unstaged&path=README.md',
        )
      ).status,
    ).toBe(200)
    expect(
      (
        await post(
          '/api/worktree/action?op=unstage&kind=staged&path=README.md',
        )
      ).status,
    ).toBe(200)
    expect(
      (
        await post(
          '/api/worktree/action?op=discard&kind=unstaged&path=README.md',
        )
      ).status,
    ).toBe(200)
    expect(readFileSync(path.join(repo, 'README.md'), 'utf8')).toBe('example\n')

    writeFileSync(path.join(repo, 'scratch.txt'), 'temporary\n')
    expect(
      (
        await post(
          '/api/worktree/action?op=discard&kind=untracked&path=scratch.txt',
        )
      ).status,
    ).toBe(200)
    expect(
      Bun.file(path.join(repo, 'scratch.txt')).exists(),
    ).resolves.toBe(false)

    const head = git(repo, ['rev-parse', 'HEAD'])
    const outputProbe = path.join(root, 'git-output-probe')
    const injectedCommit = encodeURIComponent(`--output=${outputProbe}`)
    const injectedResponse = await request(
      `/api/commit/${injectedCommit}?${query}`,
    )
    expect(injectedResponse.status).toBe(200)
    expect(await injectedResponse.text()).toContain('invalid commit sha')
    expect(Bun.file(outputProbe).exists()).resolves.toBe(false)

    await post('/api/checkout/branch?name=--detach')
    await post('/api/checkout/commit?sha=--orphan')
    expect(git(repo, ['symbolic-ref', '--short', 'HEAD'])).toBe('main')

    await post(`/api/branch/create?sha=${head}`, { name: '--help' })
    await post('/api/branch/create?sha=--help', {
      name: 'injected-start-point',
    })
    expect(git(repo, ['branch', '--list', 'injected-start-point'])).toBe('')

    expect(
      (
        await post(`/api/branch/create?sha=${head}`, {
          name: 'body-context',
        })
      ).status,
    ).toBe(200)
    expect(
      git(repo, ['rev-parse', '--verify', 'refs/heads/body-context']),
    ).toBe(head)
  } finally {
    if (previousHistoryFile === undefined) {
      delete process.env.DUMBGIT_HISTORY_FILE
    } else {
      process.env.DUMBGIT_HISTORY_FILE = previousHistoryFile
    }
    rmSync(root, { recursive: true, force: true })
  }
})

test('/api/pull is fast-forward only and surfaces errors', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dumbgit-pull-'))
  const repoDir = path.join(root, 'example')
  const historyFile = path.join(root, 'repos.json')
  const previousHistoryFile = process.env.DUMBGIT_HISTORY_FILE
  let repo = repoDir
  const post = (url: string, fields: Record<string, string> = {}) =>
    request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ repo, ...fields }).toString(),
    })
  try {
    process.env.DUMBGIT_HISTORY_FILE = historyFile
    git(root, ['init', '-b', 'main', repoDir])
    repo = realpathSync(repoDir)
    git(repo, ['config', 'user.email', 'server@example.test'])
    git(repo, ['config', 'user.name', 'Server Test'])
    writeFileSync(path.join(repo, 'a.txt'), 'a\n')
    git(repo, ['add', 'a.txt'])
    git(repo, ['commit', '-m', 'test: initialize'])
    rememberRepo(repo)

    const bare = path.join(root, 'remote.git')
    // Explicit default branch: upstream git defaults a bare repo's HEAD to
    // master, while Apple's git defaults to main — the clone/push flow below
    // must not depend on the environment.
    git(root, ['init', '--bare', '-b', 'main', bare])
    git(repo, ['remote', 'add', 'origin', bare])

    // No upstream yet → clear refusal, working tree untouched.
    const noUpstream = await post('/api/pull')
    expect(noUpstream.status).toBe(200)
    expect(await noUpstream.text()).toContain('no tracking information')

    // Publish, advance the remote from a second clone, then pull it back.
    git(repo, ['push', '-u', 'origin', 'main'])
    const second = path.join(root, 'second')
    git(root, ['clone', bare, second])
    git(second, ['config', 'user.email', 'server@example.test'])
    git(second, ['config', 'user.name', 'Server Test'])
    writeFileSync(path.join(second, 'b.txt'), 'b\n')
    git(second, ['add', 'b.txt'])
    git(second, ['commit', '-m', 'feat: remote advance'])
    git(second, ['push'])
    const remoteHead = git(second, ['rev-parse', 'HEAD'])
    expect(git(repo, ['rev-parse', 'HEAD'])).not.toBe(remoteHead)

    const pulled = await post('/api/pull')
    expect(pulled.status).toBe(200)
    expect(await pulled.text()).toContain('class="graph-root"')
    expect(git(repo, ['rev-parse', 'HEAD'])).toBe(remoteHead)

    // Remote-only branch: switch creates a local branch tracking it.
    git(second, ['switch', '-c', 'next'])
    writeFileSync(path.join(second, 'n.txt'), 'n1\n')
    git(second, ['add', 'n.txt'])
    git(second, ['commit', '-m', 'feat: next one'])
    git(second, ['push', '-u', 'origin', 'next'])
    const fetched = await (await post('/api/pull')).text()
    // The graph's switch button for `origin/next` targets the local name.
    expect(fetched).toContain('hx-post="/api/checkout/branch?name=next"')
    const switched = await post('/api/checkout/branch?name=next')
    expect(await switched.text()).not.toContain('a branch is expected')
    expect(git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('next')
    expect(git(repo, ['rev-parse', '--abbrev-ref', 'next@{u}'])).toBe('origin/next')
    git(repo, ['switch', 'main'])

    // Pull on main also fast-forwards the behind, non-checked-out `next`.
    writeFileSync(path.join(second, 'n.txt'), 'n2\n')
    git(second, ['commit', '-am', 'feat: next two'])
    git(second, ['push'])
    const nextHead = git(second, ['rev-parse', 'HEAD'])
    git(second, ['switch', 'main'])
    await post('/api/pull')
    expect(git(repo, ['rev-parse', 'next'])).toBe(nextHead)

    // Switching again reuses the existing local branch.
    await post('/api/checkout/branch?name=next')
    expect(git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('next')
    expect(git(repo, ['rev-parse', 'HEAD'])).toBe(nextHead)
    git(repo, ['switch', 'main'])

    // Diverged: remote advances again, then a local commit forks the tip.
    writeFileSync(path.join(second, 'd.txt'), 'd\n')
    git(second, ['add', 'd.txt'])
    git(second, ['commit', '-m', 'feat: second remote advance'])
    git(second, ['push'])
    const newRemoteHead = git(second, ['rev-parse', 'HEAD'])

    writeFileSync(path.join(repo, 'c.txt'), 'c\n')
    git(repo, ['add', 'c.txt'])
    git(repo, ['commit', '-m', 'feat: local advance'])
    const localHead = git(repo, ['rev-parse', 'HEAD'])
    expect(localHead).not.toBe(newRemoteHead)

    const diverged = await post('/api/pull')
    expect(diverged.status).toBe(200)
    expect(await diverged.text()).toContain('Not possible to fast-forward')
    expect(git(repo, ['rev-parse', 'HEAD'])).toBe(localHead)
  } finally {
    if (previousHistoryFile === undefined) {
      delete process.env.DUMBGIT_HISTORY_FILE
    } else {
      process.env.DUMBGIT_HISTORY_FILE = previousHistoryFile
    }
    rmSync(root, { recursive: true, force: true })
  }
})

test('RepoBar keeps the current inactive repo in the strip, groups popover items, and deduplicates dirty files', () => {
  const now = 1_700_000_000_000
  const html = renderToString(
    RepoBar({
      repoPath: '/work/quiet-current',
      now,
      repos: [
        {
          ok: true,
          repoPath: '/work/active-dirty',
          lastActiveAt: now - 60_000,
          head: { kind: 'branch', name: 'main', sha: 'a'.repeat(40) },
          rows: [],
          worktree: {
            staged: [{ path: 'same.ts', mark: 'M' }],
            unstaged: [{ path: 'same.ts', mark: 'M' }, { path: 'other.ts', mark: 'M' }],
            untracked: [],
          },
        },
        {
          ok: true,
          repoPath: '/work/quiet-current',
          lastActiveAt: now - 13 * 60 * 60 * 1000,
          head: { kind: 'branch', name: 'main', sha: 'b'.repeat(40) },
          rows: [],
          worktree: { staged: [], unstaged: [], untracked: [] },
        },
        {
          ok: true,
          repoPath: '/work/quiet-other',
          lastActiveAt: now - 24 * 60 * 60 * 1000,
          head: { kind: 'branch', name: 'main', sha: 'c'.repeat(40) },
          rows: [],
          worktree: { staged: [], unstaged: [], untracked: [] },
        },
      ],
    }),
  )

  const strip = html.match(/<div class="repo-bar-strip">[\s\S]*?<\/div>/)?.[0] ?? ''
  expect(strip).toContain('active-dirty')
  expect(strip).toContain('quiet-current')
  expect(strip).not.toContain('quiet-other')
  expect(strip).toContain('title="2 uncommitted files"')
  expect(html).toContain('Active · last 12h')
  expect(html).toContain('Others')
  expect(html).toContain('quiet-other')
})
