/** @jsxImportSource hono/jsx */
import { raw } from 'hono/html'
import type {
  ChangedFile,
  ImagePreview,
  CommitSummary,
  TagInfo,
  WorkTreeActionOp,
  WorkTreeChangeKind,
} from '../git'
import { CopyButton } from './copy'
import { CommitSubject, PathLabel, pathText } from './text'
import { highlightLines, syntaxSpans, type SyntaxToken } from './syntax'

const TAG_ICO = raw(
  `<svg class="tag-ico" xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
)

export type DiffPanelProps =
  | { state: 'empty'; swapOob?: boolean }
  | {
      state: 'summary'
      sha: string
      summary: CommitSummary
      fileUrlBase?: string
      patchPlaceholder?: string
    }
  | { state: 'error'; sha: string; stderr: string }

export type DiffRow =
  | { kind: 'hunk'; range: string; text: string; first: boolean; n: number }
  | { kind: 'meta'; text: string }
  | {
      kind: 'ctx'
      oldNo?: number
      newNo?: number
      text: string
      /** Word-level split; `chg` marks the tokens that actually changed within this line (never set for ctx). */
      word?: { t: string; chg: boolean }[]
    }
  | {
      kind: 'add'
      oldNo?: number
      newNo?: number
      text: string
      /** Word-level split; `chg` marks the tokens that actually changed within this line. */
      word?: { t: string; chg: boolean }[]
    }
  | {
      kind: 'del'
      /** Matching added line, used to align split-view replacements. */
      pairedNewNo?: number
      oldNo?: number
      newNo?: number
      text: string
      /** Word-level split; `chg` marks the tokens that actually changed within this line. */
      word?: { t: string; chg: boolean }[]
    }

/** Unified-diff framing git emits around a single file's patch — redundant when the UI already shows the path. */
const NOISE_RE =
  /^(?:diff --git |index |(?:old|new|deleted) file mode |similarity index |dissimilarity index |rename (?:from|to) |copy (?:from|to) |--- |\+\+\+ |\\ No newline)/

/** `@@ -A[,B] +C[,D] @@ ctx` → captures the old/new ranges and the hunk's section header. */
const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: (.*))?$/

function tokenize(s: string): string[] {
  return s.match(/[^\s]+|\s+/g) ?? []
}

/**
 * Above this many tokens per line, word-level LCS (O(n·m)) can stall on
 * minified or embedded-data lines; the pair then renders plain line colors.
 * Hand-written lines are typically 5–50 tokens.
 */
const WORD_DIFF_MAX_TOKENS = 500

/** Render tabs as three spaces so column alignment survives display (pi does the same). */
function replaceTabs(s: string): string {
  return s.replace(/\t/g, '   ')
}

/** Word-level diff of two strings via LCS. Tokens matched on both sides are `same`; everything else is `chg`. */
export function diffWords(a: string, b: string): {
  a: { t: string; same: boolean }[]
  b: { t: string; same: boolean }[]
} {
  const A = tokenize(a)
  const B = tokenize(b)
  const n = A.length
  const m = B.length
  const dp: number[][] = Array.from(
    { length: n + 1 },
    () => new Array<number>(m + 1).fill(0),
  )
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] =
        A[i] === B[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
    }
  }
  const ra: { t: string; same: boolean }[] = []
  const rb: { t: string; same: boolean }[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      ra.push({ t: A[i]!, same: true })
      rb.push({ t: B[j]!, same: true })
      i++
      j++
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      ra.push({ t: A[i]!, same: false })
      i++
    } else {
      rb.push({ t: B[j]!, same: false })
      j++
    }
  }
  while (i < n) {
    ra.push({ t: A[i]!, same: false })
    i++
  }
  while (j < m) {
    rb.push({ t: B[j]!, same: false })
    j++
  }
  return { a: ra, b: rb }
}

/** Match similar lines in order; inserted lines must not shift every subsequent pair. */
function matchLines(dels: string[], adds: string[]): [number, number][] {
  const a = dels.map(tokenize)
  const b = adds.map(tokenize)
  // Bound both the line alignment and all candidate word comparisons.
  if (a.length * b.length > 2500 ||
      a.reduce((n, t) => n + t.length, 0) * b.reduce((n, t) => n + t.length, 0) > 1_000_000) return []
  const scores = a.map((tokens, i) => b.map((other, j) => {
    if (tokens.length > WORD_DIFF_MAX_TOKENS || other.length > WORD_DIFF_MAX_TOKENS) return 0
    if (a.length === 1 && b.length === 1) return 1
    const words = diffWords(dels[i]!, adds[j]!)
    const length = (parts: { t: string }[]) => parts.reduce((n, t) => n + t.t.trim().length, 0)
    const total = length(words.a) + length(words.b)
    const shared = length(words.a.filter(t => t.same))
    // Whitespace alone cannot make unrelated lines a match.
    const similarity = total ? 2 * shared / total : 0
    return similarity >= 0.5 ? similarity : 0
  }))
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i]![j] = Math.max(scores[i]![j]! + dp[i + 1]![j + 1]!, dp[i + 1]![j]!, dp[i]![j + 1]!)
    }
  }
  const pairs: [number, number][] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (scores[i]![j]! > 0 && dp[i]![j] === scores[i]![j]! + dp[i + 1]![j + 1]!) {
      pairs.push([i++, j++])
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++
    else j++
  }
  return pairs
}

/** Annotate ordered, similar replacements within each consecutive deletion/addition run. */
function annotateWordDiffs(rows: DiffRow[], maxAlignedRows: number): void {
  const replacements: {
    dels: Extract<DiffRow, { kind: 'del' }>[]
    adds: Extract<DiffRow, { kind: 'add' }>[]
  }[] = []
  let alignedRows = 0
  let i = 0
  while (i < rows.length) {
    if (rows[i]!.kind === 'ctx') alignedRows++
    if (rows[i]!.kind !== 'del' && rows[i]!.kind !== 'add') {
      i++
      continue
    }
    const dels: Extract<DiffRow, { kind: 'del' }>[] = []
    while (i < rows.length && rows[i]!.kind === 'del') {
      dels.push(rows[i]! as Extract<DiffRow, { kind: 'del' }>)
      i++
    }
    const adds: Extract<DiffRow, { kind: 'add' }>[] = []
    while (i < rows.length && rows[i]!.kind === 'add') {
      adds.push(rows[i]! as Extract<DiffRow, { kind: 'add' }>)
      i++
    }
    alignedRows += Math.max(dels.length, adds.length)
    if (dels.length && adds.length) replacements.push({ dels, adds })
  }
  // Even perfect pairing cannot fit this file. Skip all LCS work before display.
  if (alignedRows > maxAlignedRows) return
  for (const { dels, adds } of replacements) {
    for (const [d, a] of matchLines(dels.map(r => r.text), adds.map(r => r.text))) {
      const del = dels[d]!
      const add = adds[a]!
      const wd = diffWords(del.text, add.text)
      del.word = wd.a.map(t => ({ t: t.t, chg: !t.same }))
      add.word = wd.b.map(t => ({ t: t.t, chg: !t.same }))
      del.pairedNewNo = add.newNo
    }
  }
}

/** Parse a unified diff into rows with old/new line numbers; del/add runs are paired for word-level highlighting. */
export function parseDiff(text: string, preserveContext = false, maxAlignedRows = Infinity): DiffRow[] {
  const rows: DiffRow[] = []
  let oldNo: number | undefined
  let newNo: number | undefined
  let hunks = 0
  // Inside a hunk `--- x` is a deleted `-- x` line, not a file header.
  let inHunk = false
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) inHunk = false
    if (line.startsWith('@@')) {
      inHunk = true
      const m = HUNK_RE.exec(line)
      const range = m
        ? `-${m[1]}${m[2] ? `,${m[2]}` : ''} +${m[3]}${m[4] ? `,${m[4]}` : ''}`
        : ''
      oldNo = m && m[1] !== '0' ? Number(m[1]) : undefined
      newNo = m && m[3] !== '0' ? Number(m[3]) : undefined
      rows.push({
        kind: 'hunk',
        range,
        text: replaceTabs(m?.[5]?.trim() ?? ''),
        first: hunks === 0,
        n: hunks,
      })
      hunks++
      continue
    }
    if (inHunk ? line.startsWith('\\') : NOISE_RE.test(line)) continue
    const head = line[0]
    if (head === ' ') {
      rows.push({ kind: 'ctx', oldNo, newNo, text: replaceTabs(line.slice(1)) })
      if (oldNo !== undefined) oldNo++
      if (newNo !== undefined) newNo++
    } else if (head === '-') {
      rows.push({ kind: 'del', oldNo, newNo, text: replaceTabs(line.slice(1)) })
      if (oldNo !== undefined) oldNo++
    } else if (head === '+') {
      rows.push({ kind: 'add', oldNo, newNo, text: replaceTabs(line.slice(1)) })
      if (newNo !== undefined) newNo++
    } else {
      rows.push({ kind: 'meta', text: line })
    }
  }
  const isBlank = (r: DiffRow) => r.text.trim() === '' && ((r.kind === 'ctx' && !preserveContext) || r.kind === 'meta')
  while (rows.length > 0 && isBlank(rows[0]!)) rows.shift()
  while (rows.length > 0 && isBlank(rows[rows.length - 1]!)) rows.pop()
  annotateWordDiffs(rows, maxAlignedRows)
  return rows
}

type CodeRow = Extract<DiffRow, { kind: 'ctx' | 'add' | 'del' }>

/** Highlight each side as one document so multi-line strings and comments keep their state. */
function syntaxByRow(rows: DiffRow[], path: string): Map<DiffRow, SyntaxToken[]> {
  const out = new Map<DiffRow, SyntaxToken[]>()
  for (const side of ['del', 'add'] as const) {
    const source = rows.filter((r): r is CodeRow => r.kind === 'ctx' || r.kind === side)
    const { tokens } = highlightLines(source.map(r => r.text), path)
    // Context lines take the new side's colors.
    if (tokens) source.forEach((r, i) => { if (r.kind === side || side === 'add') out.set(r, tokens[i]!) })
  }
  return out
}

function CodeText({ row, syntax }: { row: CodeRow; syntax?: SyntaxToken[] }) {
  if (syntax) {
    return <>{syntaxSpans(syntax, row.word).map(s => s.changed && !/^\s+$/.test(s.text)
      ? <span class="diff-word-chg">{s.text}</span>
      : <span style={s.color ? `color:${s.color}` : undefined}>{s.text}</span>)}</>
  }
  if (!row.word) return <>{row.text}</>
  return <>{row.word.map(w => w.chg && !/^\s+$/.test(w.t) ? <span class="diff-word-chg">{w.t}</span> : w.t)}</>
}

function DiffRowView({ row, syntax }: { row: DiffRow; syntax?: SyntaxToken[] }) {
  if (row.kind === 'hunk') {
    // Line numbers already locate the hunk; show only the enclosing section as a quiet divider.
    if (row.first && !row.text) return null
    return (
      <div
        class={`diff-row diff-row-hunk${row.first ? ' diff-hunk-first' : ''}`}
        title={row.range ? `@@ ${row.range} @@` : undefined}
      >
        <span class="diff-ln diff-ln-old" />
        <span class="diff-ln diff-ln-new" />
        <span class="diff-ln-text">{row.text || '⋯'}</span>
      </div>
    )
  }
  if (row.kind === 'meta') {
    return (
      <div class="diff-row diff-row-meta">
        <span class="diff-ln diff-ln-old" />
        <span class="diff-ln diff-ln-new" />
        <span class="diff-ln-text">{row.text}</span>
      </div>
    )
  }
  return (
    <div class={`diff-row diff-row-${row.kind}`}>
      <span class="diff-ln diff-ln-old">{row.kind === 'add' ? '' : (row.oldNo ?? '')}</span>
      <span class="diff-ln diff-ln-new">{row.kind === 'del' ? '' : (row.newNo ?? '')}</span>
      <span class="diff-ln-text"><CodeText row={row} syntax={syntax} /></span>
    </div>
  )
}

function FileNums(props: { file: ChangedFile }) {
  const { file: f } = props
  if (f.binary) {
    return <span class="file-num file-num-binary">binary</span>
  }
  if (
    f.added === undefined ||
    f.deleted === undefined ||
    !Number.isFinite(f.added) ||
    !Number.isFinite(f.deleted)
  ) {
    return null
  }
  return (
    <span class="file-num">
      <span class="file-num-add">+{f.added}</span>
      <span class="file-num-del"> −{f.deleted}</span>
    </span>
  )
}

type CommitLineStats = {
  added: number
  deleted: number
}

function emptyLineStats(): CommitLineStats {
  return { added: 0, deleted: 0 }
}

export function summarizeCommitFiles(files: ChangedFile[]): CommitLineStats {
  const stats = emptyLineStats()
  for (const file of files) {
    const added =
      file.added !== undefined && Number.isFinite(file.added) ? file.added : 0
    const deleted =
      file.deleted !== undefined && Number.isFinite(file.deleted)
        ? file.deleted
        : 0
    stats.added += added
    stats.deleted += deleted
  }
  return stats
}

function CommitLineCounts(props: { stats: CommitLineStats }) {
  const { stats } = props
  return (
    <span
      class="commit-line-counts"
      title={`${stats.added} additions, ${stats.deleted} deletions`}
    >
      <span class="file-num-add">+{stats.added}</span>
      <span class="file-num-del">−{stats.deleted}</span>
    </span>
  )
}

function shortCommitDate(raw: string): string {
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function DiffTag(props: { tag: TagInfo }) {
  const { tag } = props
  return (
    <div class="diff-tag">
      <span class="diff-tag-name" title={tag.name}>
        {TAG_ICO}
        {tag.name}
      </span>
      {tag.message ? <pre class="diff-tag-message">{tag.message}</pre> : null}
    </div>
  )
}

/** Unified diff body: line numbers plus word-level highlights on changed lines. */
export function DiffPatchBody(props: { text: string; path?: string; image?: ImagePreview }) {
  if (props.image) {
    return <div class="image-preview">
      {props.image.previous ? <div class="image-preview-note">Deleted image · previous version</div> : null}
      {props.image.src ? <>
        <img
          src={props.image.src}
          alt="Image preview"
          onerror="this.style.display='none';this.nextElementSibling.hidden=false"
        />
        <div class="image-preview-note" role="status" hidden>Unable to preview this image</div>
      </> : <div class="image-preview-note">{props.image.message}</div>}
    </div>
  }
  const rows = parseDiff(props.text)
  if (rows.length === 0) {
    return <pre class="diff-body diff-patch-empty">(no diff)</pre>
  }
  const syntax = props.path ? syntaxByRow(rows, props.path) : undefined
  return (
    <div class="diff-body diff-patch-pre">
      <div class="diff-lines">
        {rows.map((row, i) => (
          <DiffRowView key={i} row={row} syntax={syntax?.get(row)} />
        ))}
      </div>
    </div>
  )
}

export type WorkTreeDiffPanelProps =
  | {
      ok: true
      kind: WorkTreeChangeKind
      path: string
      oldPath?: string
      absolutePath: string
      patch: string
      image?: ImagePreview
      /** Full-file reading of this change in Compare. */
      compareUrl?: string
    }
  | { ok: false; stderr: string }

export function WorkTreeDiffPanel(props: WorkTreeDiffPanelProps) {
  if (!props.ok) {
    return (
      <div id="diff" class="diff-panel diff-error diff-worktree-file">
        <div class="diff-head">
          <div class="diff-subject">could not load diff</div>
        </div>
        <pre class="diff-body">{props.stderr}</pre>
      </div>
    )
  }

  const label = pathText(props)
  const actionUrl = (op: WorkTreeActionOp) =>
    `/api/worktree/action?op=${op}&kind=${props.kind}&path=${encodeURIComponent(props.path)}`
  const primary =
    props.kind === 'staged'
      ? {
          op: 'unstage' as const,
          label: 'unstage',
          title: `git reset -- ${label}`,
        }
      : {
          op: 'stage' as const,
          label: 'stage',
          title: `git add -- ${label}`,
        }

  const patch = props.patch.trim()

  return (
    <div
      id="diff"
      class="diff-panel diff-summary diff-worktree-file"
      data-worktree-kind={props.kind}
      data-worktree-path={props.path}
    >
      <div class="diff-head">
        <div
          class="diff-subject"
          data-copy={props.absolutePath}
          title={props.absolutePath}
        >
          <span class="diff-subject-path">{label}</span>
          <CopyButton title={`copy path for ${label}`} />
        </div>
        <div class="worktree-head-actions">
          {props.compareUrl ? (
            <a
              class="worktree-action-btn"
              href={props.compareUrl}
              title="Read the whole file in Compare (current branch vs working tree)"
            >
              compare
            </a>
          ) : null}
          <button
            type="button"
            class="worktree-action-btn"
            title={primary.title}
            hx-post={actionUrl(primary.op)}
            hx-swap="none"
          >
            {primary.label}
          </button>
          {props.kind === 'staged' ? null : (
            <button
              type="button"
              class="worktree-action-btn worktree-action-danger"
              title={`Discard changes to ${label}? This cannot be undone.`}
              data-confirm-label="confirm discard"
              hx-post={actionUrl('discard')}
              hx-swap="none"
            >
              discard
            </button>
          )}
        </div>
      </div>
      <div id="diff-patch-slot" class="diff-patch-slot diff-patch-slot-inline">
        {patch || props.image ? (
          <DiffPatchBody text={props.patch} path={props.path} image={props.image} />
        ) : (
          <pre class="diff-body diff-patch-empty">(no diff)</pre>
        )}
      </div>
    </div>
  )
}

export function DiffPanel(props: DiffPanelProps) {
  if (props.state === 'empty') {
    const oob = props.swapOob ? ({ 'hx-swap-oob': 'true' } as const) : {}
    return (
      <div id="diff" class="diff-panel diff-empty" {...oob}>
        Select a commit to see what changed
      </div>
    )
  }

  if (props.state === 'error') {
    return (
      <div id="diff" class="diff-panel diff-error">
        <div class="diff-head">
          <div class="diff-subject">{props.sha.slice(0, 7)}</div>
        </div>
        <pre class="diff-body">{props.stderr}</pre>
      </div>
    )
  }

  const { sha, summary } = props
  const stats = summarizeCommitFiles(summary.files)

  return (
    <div id="diff" class="diff-panel diff-summary">
      <input type="hidden" id="viewing-sha" value={sha} autocomplete="off" />
      <div class="diff-head">
        <div class="diff-subject">
          <CommitSubject subject={summary.subject} />
        </div>
        <div class="diff-meta" title={summary.date}>
          {summary.author} · {shortCommitDate(summary.date)} ·{' '}
          <span class="diff-meta-sha" data-copy={sha} title={sha}>
            {sha.slice(0, 7)}
            <CopyButton title="copy full hash" />
          </span>
        </div>
        {summary.body ? (
          <pre class="diff-message-body">{summary.body}</pre>
        ) : null}
        {summary.tags.length > 0 ? (
          <div class="diff-tags">
            {summary.tags.map((tag) => (
              <DiffTag tag={tag} />
            ))}
          </div>
        ) : null}
      </div>

      <div
        id="diff-files-trigger"
        class="diff-files-block"
      >
        <div class="diff-files-head">
          <span>
            changed files{' '}
            <span class="diff-files-count">({summary.files.length})</span>
          </span>
          <CommitLineCounts stats={stats} />
        </div>
        {summary.files.length > 0 ? (
          <ul class="diff-files">
            {summary.files.map((f) => {
              const fileUrl = props.fileUrlBase
                ? `${props.fileUrlBase}&path=${encodeURIComponent(f.path)}`
                : `/api/commit/${encodeURIComponent(sha)}/file?path=${encodeURIComponent(f.path)}`
              return (
                <li>
                  <button
                    type="button"
                    class="diff-file-btn"
                    title={pathText(f)}
                    hx-get={fileUrl}
                    hx-target="#diff-patch-slot"
                    hx-swap="innerHTML"
                  >
                    <span class={`file-status file-${f.status[0] ?? '_'}`}>
                      {f.status.startsWith('R') ? 'R' : f.status}
                    </span>
                    <span class="file-path">
                      <PathLabel path={f.path} oldPath={f.oldPath} />
                    </span>
                    <FileNums file={f} />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div class="diff-files-empty">(no file changes)</div>
        )}
      </div>

      <div id="diff-patch-slot" class="diff-patch-slot">
        {props.patchPlaceholder ? (
          <div class="diff-patch-placeholder">
            {props.patchPlaceholder}
          </div>
        ) : null}
      </div>
    </div>
  )
}
