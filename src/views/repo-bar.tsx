/** @jsxImportSource hono/jsx */
import path from 'node:path'
import { isRepoActive } from '../activity'
import { workspaceRepoParentLabel, type WorkspaceRepoSnapshot } from './workspace'

type BarRepo = {
  repoPath: string
  name: string
  active: boolean
  current: boolean
  dirty: number
}

function dirtyCount(repo: WorkspaceRepoSnapshot): number {
  if (!repo.ok) return 0
  const { staged, unstaged, untracked } = repo.worktree
  return new Set([...staged, ...unstaged, ...untracked].map((entry) => entry.path)).size
}

function repoHref(repoPath: string): string {
  return `/repo?repo=${encodeURIComponent(repoPath)}`
}

function DirtyMark(props: { count: number }) {
  if (!props.count) return null
  return (
    <span class="repo-dirty" title={`${props.count} uncommitted ${props.count === 1 ? 'file' : 'files'}`}>
      <span class="repo-dirty-dot" aria-hidden="true"></span>
      <span class="repo-dirty-count">{props.count}</span>
    </span>
  )
}

function SwitcherItem(props: { repo: BarRepo }) {
  const { repo } = props
  return (
    <a
      class="repo-switcher-item"
      href={repoHref(repo.repoPath)}
      title={repo.repoPath}
      data-name={repo.name.toLowerCase()}
      aria-current={repo.current ? 'page' : undefined}
    >
      <span class="repo-switcher-name">{repo.name}</span>
      <span class="repo-switcher-path">{workspaceRepoParentLabel(repo.repoPath)}</span>
      <DirtyMark count={repo.dirty} />
    </a>
  )
}

/**
 * Repo-page navigation: the Workspace's active repos as a stable strip, plus
 * a filterable list of every remembered repo. Order follows the Workspace.
 */
export function RepoBar(props: {
  repoPath: string
  repos: WorkspaceRepoSnapshot[]
  now?: number
}) {
  const now = props.now ?? Date.now()
  const repos: BarRepo[] = props.repos.map((repo) => ({
    repoPath: repo.repoPath,
    name: path.basename(repo.repoPath),
    active: isRepoActive(repo.lastActiveAt ?? 0, now),
    current: repo.repoPath === props.repoPath,
    dirty: dirtyCount(repo),
  }))
  const strip = repos.filter((repo) => repo.active || repo.current)
  const active = repos.filter((repo) => repo.active)
  const others = repos.filter((repo) => !repo.active)

  return (
    <nav id="repo-bar" class="repo-bar" aria-label="Repositories" data-repo={props.repoPath}>
      <a
        class="repo-bar-home"
        href={`/?repo=${encodeURIComponent(props.repoPath)}`}
        title="Back to workspace"
        aria-label="Back to workspace"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      </a>
      <span class="repo-bar-sep" aria-hidden="true">/</span>
      <div class="repo-bar-strip">
        {strip.map((repo) => (
          <a
            class="repo-pill"
            href={repoHref(repo.repoPath)}
            title={repo.repoPath}
            aria-current={repo.current ? 'page' : undefined}
          >
            <span class="repo-pill-name">{repo.name}</span>
            <DirtyMark count={repo.dirty} />
          </a>
        ))}
      </div>
      <button
        type="button"
        class="repo-bar-all"
        popovertarget="repo-switcher"
        aria-label={`All repos (${repos.length})`}
      >
        <span class="repo-bar-all-label">All repos</span>
        <span class="repo-bar-all-count">{repos.length}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="repo-switcher" class="repo-switcher" popover="auto" role="dialog" aria-label="Switch repository">
        <input
          type="text"
          class="repo-switcher-filter"
          autofocus
          placeholder="Filter repos"
          aria-label="Filter repos"
          autocomplete="off"
          spellcheck={false}
        />
        <div class="repo-switcher-list">
          {active.length ? (
            <section class="repo-switcher-group">
              <h2 class="repo-switcher-heading">Active · last 12h</h2>
              {active.map((repo) => <SwitcherItem repo={repo} />)}
            </section>
          ) : null}
          {others.length ? (
            <section class="repo-switcher-group">
              <h2 class="repo-switcher-heading">Others</h2>
              {others.map((repo) => <SwitcherItem repo={repo} />)}
            </section>
          ) : null}
          <p class="repo-switcher-empty" hidden>No repo matches</p>
        </div>
        <div class="repo-switcher-foot">
          <span>↑↓ move · ↵ open · esc close</span>
          <a href={`/?repo=${encodeURIComponent(props.repoPath)}`}>Workspace →</a>
        </div>
      </div>
    </nav>
  )
}
