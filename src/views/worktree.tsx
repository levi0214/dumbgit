/** @jsxImportSource hono/jsx */
import {
  DUMBGIT_PREVIEW_STASH_MSG,
  type PreviewStashUi,
  type WorkTreeEntry,
  type WorkTreeSummary,
} from '../git'
import { PathLabel } from './text'

const STASH_CMD = `git stash push -u -m ${DUMBGIT_PREVIEW_STASH_MSG}`

const MARK_LABELS: Record<string, string> = {
  M: 'modified',
  A: 'added',
  D: 'deleted',
  R: 'renamed',
  C: 'copied',
  T: 'typechange',
  U: 'unmerged',
  '??': 'new file',
}

/** Look up a friendly word for a `git status` mark like `M`, `A`, `R100`, `??`. */
function markLabel(mark: string): string {
  if (!mark) return ''
  if (mark === '??') return MARK_LABELS['??']!
  const head = mark[0]!
  return MARK_LABELS[head] ?? mark
}

function WorkTreeNums(props: {
  entry: WorkTreeEntry
  kind: 'staged' | 'unstaged' | 'untracked'
}) {
  const { entry: e } = props
  if (props.kind === 'untracked') {
    return <span class="file-num file-num-new">new</span>
  }
  if (e.binary) {
    return <span class="file-num file-num-binary">binary</span>
  }
  if (
    e.added === undefined ||
    e.deleted === undefined ||
    !Number.isFinite(e.added) ||
    !Number.isFinite(e.deleted)
  ) {
    return null
  }
  return (
    <span class="file-num">
      <span class="file-num-add">+{e.added}</span>
      <span class="file-num-del"> −{e.deleted}</span>
    </span>
  )
}

export function WorkTreeFragment(
  props: WorkTreeSummary & {
    repoPath: string
    currentSha: string
    previewStash: PreviewStashUi
  },
) {
  const { staged, unstaged, untracked, repoPath } = props
  const total = staged.length + unstaged.length + untracked.length
  const dirty =
    staged.length > 0 || unstaged.length > 0 || untracked.length > 0
  const restorable = props.previewStash.stashes.filter(
    (s) => s.baseSha === props.currentSha,
  )
  const restoreBtn =
    !dirty && restorable.length === 1 ? (
      <button
        type="button"
        class="wt-stash-btn"
        title={`git stash apply --index ${restorable[0]!.ref}; git stash drop ${restorable[0]!.ref}`}
        hx-post={`/api/worktree/stash-restore?ref=${encodeURIComponent(restorable[0]!.ref)}`}
        hx-target="#graph"
        hx-swap="outerHTML"
      >
        Restore saved edits
      </button>
    ) : null

  // Git cannot stash before the first commit.
  const stashBtn = dirty && props.currentSha ? (
    <button
      type="button"
      class="wt-stash-btn"
      title={STASH_CMD}
      aria-label={`Hide local edits (${STASH_CMD}; untracked files that are not gitignored)`}
      hx-post="/api/worktree/stash-toggle"
      hx-target="#graph"
      hx-swap="outerHTML"
    >
      Save aside
    </button>
  ) : null

  if (total === 0) {
    return (
      <div
        id="worktree"
        class="worktree-panel worktree-clean-panel"
        data-repo={repoPath}
      >
        <span class="worktree-clean">Working tree clean</span>
        {restoreBtn ? <span class="wt-clean-stash-slot">{restoreBtn}</span> : null}
      </div>
    )
  }

  const hasStaged = staged.length > 0
  const stagedRows = staged.map((entry) => ({
    entry,
    kind: 'staged' as const,
  }))
  const changeRows = hasStaged
    ? [
        ...unstaged.map((entry) => ({ entry, kind: 'unstaged' as const })),
        ...untracked.map((entry) => ({ entry, kind: 'untracked' as const })),
      ]
    : [
        ...staged.map((entry) => ({ entry, kind: 'staged' as const })),
        ...unstaged.map((entry) => ({ entry, kind: 'unstaged' as const })),
        ...untracked.map((entry) => ({ entry, kind: 'untracked' as const })),
      ]

  const files = new Set([...staged, ...unstaged, ...untracked].map((e) => e.path)).size
  let added = 0
  let deleted = 0
  for (const e of [...staged, ...unstaged]) {
    added += e.added ?? 0
    deleted += e.deleted ?? 0
  }

  // The summary already says these are changes; only a staged split needs a label.
  const sections: Array<{ title?: string; rows: typeof stagedRows | typeof changeRows }> = []
  if (hasStaged) sections.push({ title: 'ready to commit', rows: stagedRows })
  if (changeRows.length > 0) sections.push({ title: hasStaged ? 'not staged' : undefined, rows: changeRows })

  return (
    <div id="worktree" class="worktree-panel" data-repo={repoPath}>
      {/* Save aside is worktree-wide, so it sits on the summary, not on one bucket. */}
      <div class="wt-summary">
        <span class="wt-summary-title">Uncommitted changes</span>
        <span class="wt-summary-stat">
          <span>{files} {files === 1 ? 'file' : 'files'}</span>
          {added > 0 || deleted > 0 ? (
            <>
              <span class="file-num-add">+{added}</span>
              <span class="file-num-del">−{deleted}</span>
            </>
          ) : null}
        </span>
        {props.currentSha ? (
          <a
            class="wt-review"
            href={`/compare?${new URLSearchParams({ repo: repoPath, base: 'HEAD', target: 'worktree' })}`}
            title="Compare HEAD with the working tree"
          >
            Review
          </a>
        ) : null}
        {stashBtn}
      </div>
      <div class="worktree-body">
        {sections.map((s) => (
          <Section title={s.title} rows={s.rows} />
        ))}
      </div>
    </div>
  )
}

function Section(props: {
  title?: string
  rows: Array<{
    entry: WorkTreeEntry
    kind: 'staged' | 'unstaged' | 'untracked'
  }>
}) {
  if (props.rows.length === 0) return null
  return (
    <div class="wt-section">
      {props.title ? (
        <div class="wt-section-title">
          {props.title} <span class="wt-count">({props.rows.length})</span>
        </div>
      ) : null}
      <ul class="wt-list">
        {props.rows.map(({ entry: e, kind }) => {
          const label = markLabel(e.mark)
          const diffUrl = `/api/worktree/file?kind=${kind}&path=${encodeURIComponent(e.path)}`
          return (
            <li>
              <button
                type="button"
                class="wt-file-btn"
                title={
                  label ? `${label} — click for diff` : `${e.mark} — click for diff`
                }
                hx-get={diffUrl}
                hx-target="#diff"
                hx-swap="outerHTML"
                data-kind={kind}
                data-path={e.path}
              >
                <span class={`wt-mark file-${e.mark[0] ?? '_'}`}>{e.mark.startsWith('R') ? 'R' : e.mark}</span>
                <span class="wt-path">
                  <PathLabel path={e.path} oldPath={e.oldPath} />
                </span>
                <WorkTreeNums entry={e} kind={kind} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
