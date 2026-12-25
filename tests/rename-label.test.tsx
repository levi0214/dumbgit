/** @jsxImportSource hono/jsx */
import { expect, test } from 'bun:test'
import type { WorkTreeSummary } from '../src/git'
import { DiffPanel, WorkTreeDiffPanel } from '../src/views/diff'
import { WorkspaceWorktreeInspector } from '../src/views/workspace'
import { WorkTreeFragment } from '../src/views/worktree'

// A staged rename that was edited again afterwards.
const worktree: WorkTreeSummary = {
  staged: [{ mark: 'R', path: 'new.ts', oldPath: 'old.ts', added: 0, deleted: 0 }],
  unstaged: [{ mark: 'M', path: 'new.ts', added: 1, deleted: 0 }],
  untracked: [],
}
const summary = {
  subject: 'rename', body: '', author: 'Ken', date: '2026-07-18T12:00:00+08:00', tags: [],
  files: [{ status: 'R100', path: 'new.ts', oldPath: 'old.ts', added: 0, deleted: 0 }],
}

test('renames read as old → new while links carry only the real path', async () => {
  const views = [
    <WorkTreeFragment {...worktree} repoPath="/repo" currentSha="abc" previewStash={{ stashes: [] }} />,
    <WorkspaceWorktreeInspector repoPath="/repo" worktree={worktree} />,
    <DiffPanel state="summary" sha={'a'.repeat(40)} summary={summary} />,
    <WorkTreeDiffPanel ok={true} kind="staged" path="new.ts" oldPath="old.ts" absolutePath="/repo/new.ts" patch="" />,
  ]
  for (const view of views) {
    const html = await view.toString()
    expect(html).toContain('>old.ts → new.ts</span>')
    expect(html).toContain('path=new.ts"')
    expect(html).not.toContain(encodeURIComponent('→'))
  }
})

test('a file renamed and then edited counts once', async () => {
  const html = await (
    <WorkTreeFragment {...worktree} repoPath="/repo" currentSha="abc" previewStash={{ stashes: [] }} />
  ).toString()
  expect(html).toContain('<span>1 file</span>')
})

test('Save aside and Review need a first commit', async () => {
  const render = (currentSha: string) => (
    <WorkTreeFragment {...worktree} repoPath="/repo" currentSha={currentSha} previewStash={{ stashes: [] }} />
  ).toString()
  const withCommit = await render('abc')
  expect(withCommit).toContain('Save aside')
  expect(withCommit).toContain('Review')
  const unborn = await render('')
  expect(unborn).not.toContain('Save aside')
  expect(unborn).not.toContain('Review')
})
