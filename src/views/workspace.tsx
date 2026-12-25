/** @jsxImportSource hono/jsx */
import os from 'node:os'
import { isRepoActive } from '../activity'
import path from 'node:path'
import type {
  CommitSummary,
  ImagePreview,
  GraphRow,
  HeadInfo,
  WorkTreeChangeKind,
  WorkTreeEntry,
  WorkTreeSummary,
} from '../git'
import { DiffPanel, DiffPatchBody } from './diff'
import { GraphRows, graphLaneLayout } from './graph'
import { PathLabel, pathText } from './text'

export type WorkspaceRepoSnapshot =
  | {
      ok: true
      repoPath: string
      lastActiveAt?: number
      head: HeadInfo
      rows: GraphRow[]
      worktree: WorkTreeSummary
    }
  | {
      ok: false
      repoPath: string
      lastActiveAt?: number
      stderr: string
    }

function repoQuery(repoPath: string): string {
  return encodeURIComponent(repoPath)
}

export function workspaceRepoParentLabel(
  repoPath: string,
  homeDir = os.homedir(),
): string {
  const parent = path.dirname(path.resolve(repoPath))
  const relative = path.relative(homeDir, parent)
  const insideHome =
    relative === '' ||
    (!path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`))
  if (insideHome) {
    return relative ? `~/${relative.split(path.sep).join('/')}` : '~'
  }

  const parts = parent.split(path.sep).filter(Boolean)
  return `…/${parts.slice(-2).join('/')}`
}

export function workspaceSafeText(
  text: string,
  homeDir = os.homedir(),
): string {
  return text.split(homeDir).join('~')
}

export function workspaceSafeRepoText(
  text: string,
  repoPath: string,
): string {
  const repoLabel =
    `${workspaceRepoParentLabel(repoPath)}/${path.basename(repoPath)}`
  return workspaceSafeText(text.split(repoPath).join(repoLabel))
}

function worktreeEntries(worktree: WorkTreeSummary): Array<{
  kind: WorkTreeChangeKind
  entry: WorkTreeEntry
}> {
  return [
    ...worktree.staged.map((entry) => ({ kind: 'staged' as const, entry })),
    ...worktree.unstaged.map((entry) => ({
      kind: 'unstaged' as const,
      entry,
    })),
    ...worktree.untracked.map((entry) => ({
      kind: 'untracked' as const,
      entry,
    })),
  ]
}

function changeTotals(worktree: WorkTreeSummary): {
  files: number
  added: number
  deleted: number
} {
  const paths = new Set<string>()
  let added = 0
  let deleted = 0
  for (const { entry } of worktreeEntries(worktree)) {
    paths.add(entry.path)
    added += entry.added ?? 0
    deleted += entry.deleted ?? 0
  }
  return { files: paths.size, added, deleted }
}

function WorkspaceDepthToggle(props: { limit: number }) {
  const expanded = props.limit === 10
  const nextLimit = expanded ? 5 : 10
  const label = expanded
    ? 'Show 5 commits in all repositories'
    : 'Show 10 commits in all repositories'

  return (
    <button
      type="button"
      class="workspace-depth-toggle"
      aria-controls="workspace-board"
      aria-expanded={expanded ? 'true' : 'false'}
      aria-label={label}
      title={label}
      hx-get={`/fragment/workspace?limit=${nextLimit}`}
      hx-target="#workspace-board"
      hx-swap="outerHTML"
      hx-push-url={`/?limit=${nextLimit}`}
      hx-disabled-elt="this"
    >
      <svg
        class="workspace-depth-chevron"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d={expanded ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'} />
      </svg>
    </button>
  )
}

function WorkspaceRepoCard(props: {
  repo: WorkspaceRepoSnapshot
  inactive?: boolean
  limit: number
}) {
  const name = path.basename(props.repo.repoPath)
  const dragHandle = (
    <button
      type="button"
      class="workspace-drag-handle"
      draggable="true"
      title={`Drag ${name} to reorder`}
      aria-label={`Drag ${name} to reorder`}
    >
      <span class="workspace-drag-glyph">⠿</span>
    </button>
  )
  if (!props.repo.ok) {
    const repoUrl = `/repo?repo=${repoQuery(props.repo.repoPath)}`
    return (
      <article
        class={`workspace-repo-card workspace-repo-error${props.inactive ? ' workspace-repo-inactive' : ''}`}
        data-workspace-repo={props.repo.repoPath}
      >
        {dragHandle}
        <a
          class="workspace-card-head"
          href={repoUrl}
          title={props.repo.repoPath}
        >
          <span class="workspace-repo-name">{name}</span>
          <span class="workspace-open-hint" aria-hidden="true">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </span>
        </a>
        <pre>
          {workspaceSafeRepoText(props.repo.stderr, props.repo.repoPath)}
        </pre>
        <WorkspaceDepthToggle limit={props.limit} />
      </article>
    )
  }

  const { repo } = props
  const laneLayout = graphLaneLayout(repo.rows)
  const totals = changeTotals(repo.worktree)
  const dirty = totals.files > 0
  const repoUrl = `/repo?repo=${repoQuery(repo.repoPath)}`
  const worktreeUrl = `/workspace/worktree?repo=${repoQuery(repo.repoPath)}`

  return (
    <article
      class={`workspace-repo-card${dirty ? ' workspace-repo-dirty' : ''}${props.inactive ? ' workspace-repo-inactive' : ''}`}
      data-workspace-repo={repo.repoPath}
    >
      {dragHandle}
      <a class="workspace-card-head" href={repoUrl} title={repo.repoPath}>
        <span class="workspace-repo-name">{name}</span>
        <span class="workspace-open-hint" aria-hidden="true">
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </span>
      </a>

      <button
        type="button"
        class={`workspace-worktree-summary${dirty ? ' workspace-worktree-dirty' : ''}`}
        data-workspace-select="worktree"
        data-repo={repo.repoPath}
        hx-get={worktreeUrl}
        hx-target="#workspace-inspector"
        hx-swap="outerHTML"
      >
        <span class="workspace-worktree-label">
          <span>{dirty ? 'Uncommitted changes' : 'Working tree clean'}</span>
          {dirty ? (
            <span class="workspace-worktree-stats">
              {totals.files} files
              {totals.added > 0 ? (
                <span class="file-num-add"> +{totals.added}</span>
              ) : null}
              {totals.deleted > 0 ? (
                <span class="file-num-del"> −{totals.deleted}</span>
              ) : null}
            </span>
          ) : null}
        </span>
      </button>

      <div class="workspace-timeline">
        <div class={`log-lines${repo.rows.length === 0 ? ' empty' : ''}`}>
          {repo.rows.length > 0 ? (
            <GraphRows
              rows={repo.rows}
              detached={repo.head.kind === 'detached'}
              currentBranch={
                repo.head.kind === 'branch' ? repo.head.name : null
              }
              currentUpstream={
                repo.head.kind === 'branch' ? repo.head.upstream ?? null : null
              }
              stashes={[]}
              laneLayoutByRow={laneLayout.rows}
              compact
              readonly
              workspaceRepoPath={repo.repoPath}
              diffTarget="#workspace-inspector"
              diffUrlForSha={(sha) =>
                `/workspace/commit?repo=${repoQuery(repo.repoPath)}` +
                `&sha=${encodeURIComponent(sha)}`
              }
            />
          ) : (
            '(no commits yet)'
          )}
        </div>
      </div>
      <WorkspaceDepthToggle limit={props.limit} />
    </article>
  )
}

export function WorkspaceView(props: {
  repos: WorkspaceRepoSnapshot[]
  limit: number
}) {
  return (
    <main class="workspace-page">
      <WorkspaceBoard {...props} />

      <WorkspaceInspectorEmpty />
    </main>
  )
}

export function WorkspaceBoard(props: {
  repos: WorkspaceRepoSnapshot[]
  limit: number
}) {
  // TODO: Revisit automatic activity ordering vs. manual drag ordering. This
  // continuous list suggests free placement, but dragging is limited to repos
  // with the same activity state, and state changes can move cards afterward.
  // Consider removing drag ordering while keeping active repos first and the
  // remembered order within each state. Leave current behavior until decided.
  const now = Date.now()
  return (
    <section
      id="workspace-board"
      class="workspace-board"
      aria-label="Repositories"
      data-workspace-limit={String(props.limit)}
    >
      {[true, false].map((active) =>
        props.repos
          .filter((repo) => isRepoActive(repo.lastActiveAt ?? 0, now) === active)
          .map((repo) => (
            <WorkspaceRepoCard key={repo.repoPath} repo={repo} limit={props.limit} inactive={!active} />
          )),
      )}
      {!props.repos.length ? <p class="workspace-empty">Open a repository with dg to add it here.</p> : null}
    </section>
  )
}

export function WorkspaceInspectorEmpty() {
  return (
    <section
      id="workspace-inspector"
      class="workspace-inspector"
      hidden
    ></section>
  )
}

function WorkspaceInspectorContext(props: {
  name: string
  detail: string
}) {
  return (
    <button
      type="button"
      class="workspace-inspector-context workspace-inspector-collapse"
      title="Collapse inspector (Esc)"
      aria-label="Collapse inspector"
    >
      <strong>{props.name}</strong>
      <span>{props.detail}</span>
      <svg
        class="workspace-inspector-chevron"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
      <span class="workspace-inspector-close-hint" aria-hidden="true">
        <span>Close</span>
        <kbd>Esc</kbd>
      </span>
    </button>
  )
}

export function WorkspaceCommitInspector(props: {
  repoPath: string
  sha: string
  summary:
    | { ok: true; value: CommitSummary }
    | { ok: false; stderr: string }
}) {
  const name = path.basename(props.repoPath)
  if (!props.summary.ok) {
    return (
      <section id="workspace-inspector" class="workspace-inspector">
        <WorkspaceInspectorContext
          name={name}
          detail={props.sha.slice(0, 7)}
        />
        <DiffPanel
          state="error"
          sha={props.sha}
          stderr={workspaceSafeRepoText(
            props.summary.stderr,
            props.repoPath,
          )}
        />
      </section>
    )
  }

  return (
    <section
      id="workspace-inspector"
      class="workspace-inspector"
      data-workspace-repo={props.repoPath}
      data-workspace-sha={props.sha}
    >
      <WorkspaceInspectorContext
        name={name}
        detail={`commit · ${props.sha.slice(0, 7)}`}
      />
      <DiffPanel
        state="summary"
        sha={props.sha}
        summary={props.summary.value}
        fileUrlBase={
          `/workspace/commit/file?repo=${repoQuery(props.repoPath)}` +
          `&sha=${encodeURIComponent(props.sha)}`
        }
        patchPlaceholder="Select a file to view its diff"
      />
    </section>
  )
}

function WorkspaceFileNums(props: {
  file: {
    added?: number
    deleted?: number
    binary?: boolean
  }
}) {
  if (props.file.binary) {
    return <span class="file-num file-num-binary">binary</span>
  }
  if (
    props.file.added === undefined &&
    props.file.deleted === undefined
  ) {
    return null
  }
  return (
    <span class="file-num">
      <span class="file-num-add">+{props.file.added ?? 0}</span>
      <span class="file-num-del"> −{props.file.deleted ?? 0}</span>
    </span>
  )
}

function WorkspaceWorktreeFile(props: {
  repoPath: string
  kind: WorkTreeChangeKind
  entry: WorkTreeEntry
}) {
  const fileUrl =
    `/workspace/worktree/file?repo=${repoQuery(props.repoPath)}` +
    `&kind=${props.kind}&path=${encodeURIComponent(props.entry.path)}`
  return (
    <li>
      <button
        type="button"
        class="diff-file-btn"
        title={`${props.kind} · ${pathText(props.entry)}`}
        hx-get={fileUrl}
        hx-target="#diff-patch-slot"
        hx-swap="innerHTML"
      >
        <span
          class={`file-status file-${props.entry.mark[0] ?? '_'}`}
        >
          {props.entry.mark.startsWith('R') ? 'R' : props.entry.mark}
        </span>
        <span class="file-path">
          <PathLabel path={props.entry.path} oldPath={props.entry.oldPath} />
        </span>
        <WorkspaceFileNums file={props.entry} />
      </button>
    </li>
  )
}

export function WorkspaceWorktreeInspector(props: {
  repoPath: string
  worktree: WorkTreeSummary
}) {
  const entries = worktreeEntries(props.worktree)
  const groups: Array<{
    kind: WorkTreeChangeKind
    label: string
    entries: WorkTreeEntry[]
  }> = [
    {
      kind: 'staged',
      label: 'Staged',
      entries: props.worktree.staged,
    },
    {
      kind: 'unstaged',
      label: 'Unstaged',
      entries: props.worktree.unstaged,
    },
    {
      kind: 'untracked',
      label: 'Untracked',
      entries: props.worktree.untracked,
    },
  ]
  const name = path.basename(props.repoPath)
  return (
    <section
      id="workspace-inspector"
      class="workspace-inspector"
      data-workspace-repo={props.repoPath}
      data-workspace-kind="worktree"
    >
      <WorkspaceInspectorContext name={name} detail="working tree" />
      <div class="diff-panel diff-summary workspace-worktree-inspector">
        <div class="diff-head">
          <div class="diff-subject">
            {entries.length > 0
              ? `${entries.length} changed ${entries.length === 1 ? 'entry' : 'entries'}`
              : 'Working tree clean'}
          </div>
        </div>
        <div class="diff-files-block">
          {entries.length > 0 ? (
            <div class="workspace-file-groups">
              {groups
                .filter((group) => group.entries.length > 0)
                .map((group) => (
                  <section
                    class={`workspace-file-group workspace-file-group-${group.kind}`}
                    aria-label={group.label}
                  >
                    <div class="workspace-file-group-head">
                      <span>{group.label}</span>
                      <span>{group.entries.length}</span>
                    </div>
                    <ul class="diff-files">
                      {group.entries.map((entry) => (
                        <WorkspaceWorktreeFile
                          key={`${group.kind}:${entry.path}`}
                          repoPath={props.repoPath}
                          kind={group.kind}
                          entry={entry}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          ) : (
            <div class="diff-files-empty">(no local changes)</div>
          )}
        </div>
        <div id="diff-patch-slot" class="diff-patch-slot">
          <div class="diff-patch-placeholder">
            {entries.length > 0
              ? 'Select a file to view its diff'
              : 'No local changes to inspect'}
          </div>
        </div>
      </div>
    </section>
  )
}

export function WorkspacePatch(props: { patch: string; path?: string; image?: ImagePreview }) {
  if (!props.patch.trim() && !props.image) {
    return <pre class="diff-body diff-patch-empty">(no diff)</pre>
  }
  return <DiffPatchBody text={props.patch} path={props.path} image={props.image} />
}
