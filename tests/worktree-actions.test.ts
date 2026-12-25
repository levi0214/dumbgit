import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compare } from '../src/compare'
import {
  applyWorkTreeAction,
  commitFilePatch,
  commitSummary,
  headInfo,
  logGraphRows,
  workspaceRepoFingerprint,
  workTreeFilePatch,
  workTreeSummary,
} from '../src/git'

let root = ''
const git = (...args: string[]) => {
  const result = Bun.spawnSync(['git', ...args], { cwd: root })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString())
  return result.stdout.toString().trimEnd()
}
const write = (name: string, text: string) => writeFileSync(join(root, name), text)
const read = (name: string) => readFileSync(join(root, name), 'utf8')
const commitAll = (message: string) => {
  git('add', '.')
  git('commit', '-qm', message)
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'dumbgit-actions-')))
  git('init', '-qb', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.com')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

test('actions on a path with glob characters leave matching files alone', async () => {
  write('[id].ts', 'before\n')
  write('i.ts', 'before\n')
  commitAll('test: initial')
  write('[id].ts', 'after\n')
  write('i.ts', 'precious\n')

  expect(await applyWorkTreeAction('unstaged', 'stage', '[id].ts', root)).toEqual({ ok: true })
  expect(git('diff', '--cached', '--name-only')).toBe('[id].ts')

  git('add', '.')
  expect(await applyWorkTreeAction('staged', 'unstage', '[id].ts', root)).toEqual({ ok: true })
  expect(git('diff', '--cached', '--name-only')).toBe('i.ts')

  git('reset', '-q')
  expect(await applyWorkTreeAction('unstaged', 'discard', '[id].ts', root)).toEqual({ ok: true })
  expect(read('[id].ts')).toBe('before\n')
  expect(read('i.ts')).toBe('precious\n')
})

test('discarding an untracked path with glob characters keeps matching untracked files', async () => {
  write('[id].ts', 'new\n')
  write('i.ts', 'precious\n')
  expect(await applyWorkTreeAction('untracked', 'discard', '[id].ts', root)).toEqual({ ok: true })
  expect(existsSync(join(root, '[id].ts'))).toBe(false)
  expect(read('i.ts')).toBe('precious\n')
})

test('background reads neither rewrite the index nor report untouched content', async () => {
  write('a.txt', 'same\n')
  commitAll('test: initial')
  // Same content with a new mtime: git status would refresh the index, taking index.lock.
  await Bun.sleep(1100)
  write('a.txt', 'same\n')
  const index = () => {
    const { ino, mtimeMs } = statSync(join(root, '.git/index'))
    return { ino, mtimeMs }
  }
  const before = index()
  await workspaceRepoFingerprint(root)
  expect(await workTreeSummary(root)).toEqual({ staged: [], unstaged: [], untracked: [] })
  expect(index()).toEqual(before)
  expect((await compare(root, { base: 'HEAD', target: 'worktree' })).files).toEqual([])
})

for (const name of ['笔记.md', 'tab\there.txt', 'quo"te.txt', ' spaced .txt']) {
  test(`lists, stages, unstages and shows ${JSON.stringify(name)}`, async () => {
    write(name, 'one\n')
    expect((await workTreeSummary(root)).untracked.map((e) => e.path)).toEqual([name])
    expect(await workTreeFilePatch('untracked', name, root)).toMatchObject({ ok: true, patch: expect.stringContaining('+one') })
    expect(await applyWorkTreeAction('untracked', 'stage', name, root)).toEqual({ ok: true })
    expect((await workTreeSummary(root)).staged).toMatchObject([{ mark: 'A', path: name, added: 1, deleted: 0 }])
    git('commit', '-qm', 'test: add')

    const sha = git('rev-parse', 'HEAD')
    const summary = await commitSummary(sha, {}, root)
    if (!summary.ok) throw new Error(summary.stderr)
    expect(summary.value.files).toMatchObject([{ status: 'A', path: name, added: 1, deleted: 0 }])
    expect(await commitFilePatch(sha, name, undefined, root)).toMatchObject({ ok: true, patch: expect.stringContaining('+one') })

    write(name, 'two\n')
    expect((await workTreeSummary(root)).unstaged).toMatchObject([{ mark: 'M', path: name, added: 1, deleted: 1 }])
    expect(await applyWorkTreeAction('unstaged', 'stage', name, root)).toEqual({ ok: true })
    expect(await applyWorkTreeAction('staged', 'unstage', name, root)).toEqual({ ok: true })
    expect(await applyWorkTreeAction('unstaged', 'discard', name, root)).toEqual({ ok: true })
    expect(read(name)).toBe('one\n')
  })
}

test('unstaging a rename restores both sides of the index', async () => {
  write('old.txt', 'one\ntwo\nthree\n')
  commitAll('test: initial')
  git('mv', 'old.txt', 'new.txt')
  expect(await applyWorkTreeAction('staged', 'unstage', 'old.txt → new.txt', root)).toEqual({ ok: true })
  expect(git('diff', '--cached', '--name-only')).toBe('')
  expect(read('new.txt')).toBe('one\ntwo\nthree\n')
})

test('discarding an unstaged rename brings the old file back', async () => {
  git('config', 'diff.renames', 'true')
  write('old.txt', 'one\ntwo\nthree\n')
  commitAll('test: initial')
  renameSync(join(root, 'old.txt'), join(root, 'new.txt'))
  git('add', '-N', 'new.txt')
  expect(await applyWorkTreeAction('unstaged', 'discard', 'old.txt → new.txt', root)).toEqual({ ok: true })
  expect(read('old.txt')).toBe('one\ntwo\nthree\n')
})

test('splits staged and unstaged edits, and lists a conflict once per side', async () => {
  write('a.txt', 'base\n')
  write('mode.sh', 'run\n')
  commitAll('test: initial')
  write('a.txt', 'staged\n')
  git('add', '.')
  write('a.txt', 'staged\nunstaged\n')
  chmodSync(join(root, 'mode.sh'), 0o755)
  expect(await workTreeSummary(root)).toMatchObject({
    staged: [{ mark: 'M', path: 'a.txt', added: 1, deleted: 1 }],
    unstaged: [{ mark: 'M', path: 'a.txt', added: 1, deleted: 0 }, { mark: 'M', path: 'mode.sh' }],
    untracked: [],
  })

  git('reset', '-q', '--hard')
  git('switch', '-qc', 'side')
  write('a.txt', 'side\n')
  commitAll('test: side')
  git('switch', '-q', 'main')
  write('a.txt', 'main\n')
  commitAll('test: main')
  expect(() => git('merge', 'side')).toThrow()
  const conflicted = await workTreeSummary(root)
  expect(conflicted.staged.map((e) => e.mark + e.path)).toEqual(['Ua.txt'])
  expect(conflicted.unstaged.map((e) => e.mark + e.path)).toEqual(['Ua.txt'])
})

test('an unreadable repository is an error, not a clean working tree', async () => {
  rmSync(join(root, '.git'), { recursive: true })
  await expect(workTreeSummary(root)).rejects.toThrow('not a git repository')
})

test('a merge commit shows what it brought into its first parent', async () => {
  write('base.txt', 'base\n')
  commitAll('test: initial')
  git('switch', '-qc', 'side')
  write('side.txt', 'side\n')
  commitAll('test: side')
  git('switch', '-q', 'main')
  write('main.txt', 'main\n')
  commitAll('test: main')
  git('merge', '-q', '--no-ff', '-m', 'test: merge', 'side')

  const sha = git('rev-parse', 'HEAD')
  const summary = await commitSummary(sha, {}, root)
  if (!summary.ok) throw new Error(summary.stderr)
  expect(summary.value.files).toMatchObject([{ status: 'A', path: 'side.txt', added: 1, deleted: 0 }])
  expect(await commitFilePatch(sha, 'side.txt', undefined, root)).toMatchObject({ ok: true, patch: expect.stringContaining('+side') })
})

test('a repository without commits can be read, staged and unstaged', async () => {
  expect(await headInfo(root)).toEqual({ kind: 'branch', name: 'main', sha: '', upstream: undefined })
  expect(await logGraphRows(10, root)).toEqual([])
  write('first.txt', 'first\n')
  expect(await applyWorkTreeAction('untracked', 'stage', 'first.txt', root)).toEqual({ ok: true })
  expect(await applyWorkTreeAction('staged', 'unstage', 'first.txt', root)).toEqual({ ok: true })
  expect((await workTreeSummary(root)).untracked.map((e) => e.path)).toEqual(['first.txt'])
})
