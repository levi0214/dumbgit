import { describe, expect, test } from 'bun:test'
import { renderToString } from 'hono/jsx/dom/server'
import type { GraphRow } from '../src/git'
import {
  GraphFragment,
  GraphLoadMore,
  GraphRows,
  graphLaneLayout,
  graphRowGutterCols,
} from '../src/views/graph'
import { WorkTreeFragment } from '../src/views/worktree'

function commit(sha: string, parents: string[]): GraphRow {
  return {
    kind: 'commit',
    row: {
      parents: parents.map((parent) => parent.repeat(40)),
      shaFull: sha.repeat(40),
      shaShort: sha.repeat(7),
      decorateRaw: '',
      subject: 'subject',
      author: 'author',
      date: '2026-01-01T00:00:00+00:00',
      inHistory: true,
    },
  }
}

describe('graphLaneLayout', () => {
  test('keeps first-parent branches separate until the parent vertex', () => {
    const rows = [
      commit('d', ['a', 'b']),
      commit('a', ['c']),
      commit('b', ['c']),
      commit('c', ['e']),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows[0]).toEqual({
      lane: 0,
      nodeColor: 0,
      incoming: [],
      outgoing: [{ lane: 0, color: 0 }, { lane: 1, color: 1 }],
      passThrough: [],
    })
    expect(layout.rows[1]).toEqual({
      lane: 0,
      nodeColor: 0,
      incoming: [{ lane: 0, color: 0 }],
      outgoing: [{ lane: 0, color: 0 }],
      passThrough: [{ from: 1, to: 1, color: 1 }],
    })
    expect(layout.rows[2]).toEqual({
      lane: 1,
      nodeColor: 1,
      incoming: [{ lane: 1, color: 1 }],
      outgoing: [{ lane: 1, color: 1 }],
      passThrough: [{ from: 0, to: 0, color: 0 }],
    })
    expect(layout.rows[3]).toEqual({
      lane: 0,
      nodeColor: 0,
      incoming: [{ lane: 0, color: 0 }, { lane: 1, color: 1 }],
      outgoing: [{ lane: 0, color: 0 }],
      passThrough: [],
    })
    expect(layout.rows.map(graphRowGutterCols)).toEqual([3, 3, 3, 3])

    const html = renderToString(
      GraphRows({
        rows,
        detached: false,
        currentBranch: null,
        currentUpstream: null,
        stashes: [],
        laneLayoutByRow: layout.rows,
        readonly: true,
      }),
    )
    expect(html).toMatch(
      /d="M 20 -6 C[^"]*4 8"[^>]*stroke="#e653a8"/,
    )
  })

  test('reuses a target branch route for an additional merge parent', () => {
    const rows = [
      commit('x', ['b']),
      commit('m', ['a', 'b']),
      commit('a', ['c']),
      commit('b', ['c']),
      commit('c', []),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows[1]!.outgoing).toEqual([
      { lane: 1, color: 1 },
      { lane: 0, color: 0 },
    ])
    expect(graphRowGutterCols(layout.rows[1]!)).toBe(3)
  })

  test('keeps the earliest tip color along its first-parent ancestry', () => {
    // The side branch reaches c before the main path reaches a. A streaming
    // allocator would let that pending path recolor c and everything below it.
    const rows = [
      commit('h', ['a']),
      commit('x', ['b']),
      commit('b', ['c']),
      commit('a', ['c']),
      commit('c', ['d']),
      commit('d', []),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows.map((row) => row.nodeColor)).toEqual([0, 1, 1, 0, 0, 0])
    expect([0, 3, 4, 5].map((index) => layout.rows[index]!.nodeColor)).toEqual([
      0, 0, 0, 0,
    ])
    expect(layout.rows[4]!.incoming).toEqual([
      { lane: 0, color: 0 },
      { lane: 1, color: 1 },
    ])
  })

  test('carries sibling branches through intervening rows to their shared parent', () => {
    const rows = [
      commit('m', ['q']),
      commit('r', ['s']),
      commit('s', ['q']),
      commit('g', ['t']),
      commit('t', ['q']),
      commit('q', ['o']),
      commit('o', []),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows[3]!.passThrough).toEqual([
      { from: 0, to: 0, color: 0 },
      { from: 1, to: 1, color: 1 },
    ])
    expect(layout.rows[4]!.passThrough).toEqual([
      { from: 0, to: 0, color: 0 },
      { from: 1, to: 1, color: 1 },
    ])
    expect(layout.rows[5]!.incoming).toEqual([
      { lane: 0, color: 0 },
      { lane: 1, color: 1 },
      { lane: 2, color: 2 },
    ])
  })

  test('compacts surviving lanes left when an earlier path ends', () => {
    const rows = [
      commit('a', ['b']),
      commit('c', ['d']),
      commit('b', []),
      commit('d', []),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows.map((row) => row.lane)).toEqual([0, 1, 0, 0])
    expect(layout.rows.map(graphRowGutterCols)).toEqual([1, 3, 3, 1])
    expect(layout.rows[2]!.passThrough).toEqual([
      { from: 1, to: 0, color: 1 },
    ])
  })

  test('keeps one graph column after lanes converge', () => {
    const rows = [
      commit('d', ['a', 'b']),
      commit('a', ['c']),
      commit('b', ['c']),
      commit('c', ['e']),
      commit('e', ['f']),
    ]

    const layout = graphLaneLayout(rows)

    expect(layout.rows.map(graphRowGutterCols)).toEqual([3, 3, 3, 3, 1])

    const html = renderToString(
      GraphRows({
        rows,
        detached: false,
        currentBranch: null,
        currentUpstream: null,
        stashes: [],
        laneLayoutByRow: layout.rows,
        readonly: true,
      }),
    )
    const widths = [...html.matchAll(/class="graph-lanes-svg"[^>]*style="width:(\d+)px/g)]
      .map((match) => Number(match[1]))
    expect(widths).toEqual([48, 48, 48, 48, 48])
  })

  test('keeps every active lane continuous through an inserted stash row', () => {
    const rows = [
      commit('d', ['a', 'b']),
      commit('a', ['c']),
      commit('b', ['c']),
      commit('c', ['e']),
    ]
    const layout = graphLaneLayout(rows)
    const html = renderToString(
      GraphRows({
        rows,
        detached: false,
        currentBranch: null,
        currentUpstream: null,
        stashes: [
          {
            ref: 'stash@{0}',
            baseSha: 'c'.repeat(40),
            subject: 'On main: dumbgit-preview-stash',
            date: new Date().toISOString(),
          },
        ],
        laneLayoutByRow: layout.rows,
      }),
    )

    const stashSvg = html.match(
      /<svg class="graph-lanes-svg graph-stash-lanes"[\s\S]*?<\/svg>/,
    )?.[0]
    expect(stashSvg).toContain('stroke="#169fe6"')
    expect(stashSvg).toContain('stroke="#e653a8"')
    expect(stashSvg).toContain('stroke="#39d353"')
    expect(html).toContain('class="ref-stash-ico"')
    expect(html).toContain('graph-stash-node')
    expect(html).toContain('d="M 36 -6 C')
    expect(html).toContain('class="stash-summary-btn"')
    expect(html).toContain('hx-get="/api/stash?ref=stash%40%7B0%7D"')
  })

  test('places stashes from the first locally free lane across load depths', () => {
    const base = commit('b', [])
    const extra = commit('x', [])
    const baseLayout = {
      lane: 0,
      nodeColor: 0,
      incoming: [{ lane: 0, color: 0 }],
      outgoing: [],
      passThrough: [{ from: 1, to: 1, color: 1 }],
    }
    const stashes = Array.from({ length: 4 }, (_, index) => ({
      ref: `stash@{${index}}`,
      baseSha: 'b'.repeat(40),
      subject: 'preview stash',
      date: new Date().toISOString(),
    }))
    const render = (expanded: boolean) =>
      renderToString(
        GraphRows({
          rows: expanded ? [base, extra] : [base],
          detached: false,
          currentBranch: null,
          currentUpstream: null,
          stashes,
          laneLayoutByRow: expanded
            ? [
                baseLayout,
                {
                  lane: 3,
                  nodeColor: 3,
                  incoming: [],
                  outgoing: [],
                  passThrough: [],
                },
              ]
            : [baseLayout],
          readonly: true,
        }),
      )

    const stashNodes = (html: string) =>
      [...html.matchAll(/graph-stash-node"[^>]*cx="(\d+)"[^>]*stroke="([^"]+)"/g)]
        .map((match) => [Number(match[1]), match[2]])
    const initial = render(false)
    const expanded = render(true)

    expect(stashNodes(initial)).toEqual([
      [36, '#39d353'],
      [52, '#f0a51a'],
      [68, '#a78bfa'],
      [84, '#22c7b8'],
    ])
    expect(stashNodes(expanded)).toEqual(stashNodes(initial))
    expect(initial).toContain('style="width:98px;height:16px"')
    expect(expanded).toContain('style="width:98px;height:16px"')
  })

  test('replaces only the log while preserving the graph scroll container', () => {
    const html = renderToString(
      GraphLoadMore({ nextLimit: 100, show: true }),
    )

    expect(html).toContain('hx-get="/fragment/graph/log?limit=100"')
    expect(html).toContain('hx-target="#graph-log"')
    expect(html).not.toContain('hx-target="#graph"')
  })

  test('marks commit rows for a larger workspace click target', () => {
    const row = commit('a', [])
    if (row.kind !== 'commit') throw new Error('expected commit row')
    row.row.decorateRaw = 'HEAD -> feature/a-very-long-branch-name'
    const layout = graphLaneLayout([row])
    const html = renderToString(
      GraphRows({
        rows: [row],
        detached: false,
        currentBranch: 'feature/a-very-long-branch-name',
        currentUpstream: null,
        stashes: [],
        laneLayoutByRow: layout.rows,
        readonly: true,
        workspaceRepoPath: '/tmp/example',
        diffUrlForSha: (sha) => `/workspace/commit?sha=${sha}`,
        diffTarget: '#workspace-inspector',
      }),
    )

    expect(html).toContain('data-commit-row="true"')
    expect(html).toContain('data-workspace-select="commit"')
    expect(html).toContain('class="branch-prefix-name"')
    expect(html).toContain('data-commit-trigger="true"')
    expect(html).toContain('data-commit-ignore="true"')
  })
})

describe('current branch action buttons', () => {
  test('push always, pull only when an upstream exists', () => {
    const row = commit('a', [])
    if (row.kind !== 'commit') throw new Error('expected commit row')
    row.row.decorateRaw = 'HEAD -> main, origin/main'
    const layout = graphLaneLayout([row])

    const render = (currentUpstream: string | null) =>
      renderToString(
        GraphRows({
          rows: [row],
          detached: false,
          currentBranch: 'main',
          currentUpstream,
          stashes: [],
          laneLayoutByRow: layout.rows,
        }),
      )

    const withUpstream = render('origin/main')
    expect(withUpstream).toContain('hx-post="/api/push"')
    expect(withUpstream).toContain('hx-post="/api/pull"')

    const withoutUpstream = render(null)
    expect(withoutUpstream).toContain('hx-post="/api/push"')
    expect(withoutUpstream).not.toContain('hx-post="/api/pull"')
  })
})

describe('contextual compare links and worktree summary', () => {
  test('adds compare links to both primary and secondary branch chips', () => {
    const row = commit('a', [])
    if (row.kind !== 'commit') throw new Error('expected commit row')
    row.row.decorateRaw = 'refs/heads/main, refs/remotes/origin/release'
    const layout = graphLaneLayout([row])

    const html = renderToString(
      GraphRows({
        rows: [row],
        detached: false,
        currentBranch: 'feat/bar',
        currentUpstream: null,
        stashes: [],
        laneLayoutByRow: layout.rows,
        repoPath: '/tmp/repo',
      }),
    )

    expect(html).toContain(
      'href="/compare?repo=%2Ftmp%2Frepo&amp;base=refs%2Fheads%2Fmain&amp;target=refs%2Fheads%2Ffeat%2Fbar"',
    )
    expect(html).toContain(
      'href="/compare?repo=%2Ftmp%2Frepo&amp;base=refs%2Fremotes%2Forigin%2Frelease&amp;target=refs%2Fheads%2Ffeat%2Fbar"',
    )
  })

  test('links header compare to defaultBranch on feature branches and plain Compare on defaultBranch', () => {
    const base = {
      ok: true as const,
      rows: [],
      worktree: { staged: [], unstaged: [], untracked: [] },
      previewStash: { stashes: [] },
      repoPath: '/tmp/repo',
      serverPid: 1,
      graphCommitLimit: 50,
      graphNextLimit: 100,
      showLoadMore: false,
      defaultBranch: 'main',
    }
    const onFeature = renderToString(
      GraphFragment({
        ...base,
        head: { kind: 'branch', name: 'feat/bar', sha: 'a'.repeat(40) },
      }),
    )
    expect(onFeature).toContain('vs main')
    expect(onFeature).toContain(
      'href="/compare?repo=%2Ftmp%2Frepo&amp;base=refs%2Fheads%2Fmain&amp;target=refs%2Fheads%2Ffeat%2Fbar"',
    )

    const onMain = renderToString(
      GraphFragment({
        ...base,
        head: { kind: 'branch', name: 'main', sha: 'a'.repeat(40) },
      }),
    )
    expect(onMain).not.toContain('vs main')
    expect(onMain).toContain('href="/compare?repo=%2Ftmp%2Frepo"')
  })

  test('hides zero line counts when only untracked files are present', () => {
    const untrackedOnly = renderToString(
      WorkTreeFragment({
        staged: [],
        unstaged: [],
        untracked: [{ path: 'new.txt', mark: '??' }],
        repoPath: '/tmp/repo',
        currentSha: 'a'.repeat(40),
        previewStash: { stashes: [] },
      }),
    )
    expect(untrackedOnly).toContain('Uncommitted changes')
    expect(untrackedOnly).toContain('1 file')
    expect(untrackedOnly).not.toContain('+0')
    expect(untrackedOnly).not.toContain('−0')
    expect(untrackedOnly).toContain(
      'href="/compare?repo=%2Ftmp%2Frepo&amp;base=HEAD&amp;target=worktree"',
    )

    const withLines = renderToString(
      WorkTreeFragment({
        staged: [{ path: 'a.ts', mark: 'M', added: 3, deleted: 1 }],
        unstaged: [{ path: 'a.ts', mark: 'M', added: 2, deleted: 0 }],
        untracked: [],
        repoPath: '/tmp/repo',
        currentSha: 'a'.repeat(40),
        previewStash: { stashes: [] },
      }),
    )
    expect(withLines).toContain('1 file')
    expect(withLines).toContain('+5')
    expect(withLines).toContain('−1')
  })
})
