/** @jsxImportSource hono/jsx */

/** `type(scope)!: ` — the Conventional Commits prefix, including its trailing space. */
const COMMIT_PREFIX = /^[a-z]+(?:\([^()\n]*\))?!?:\s+(?=\S)/i

/** Commit subject with a quieter Conventional Commits prefix, so the subject leads. */
export function CommitSubject(props: { subject: string }) {
  const prefix = COMMIT_PREFIX.exec(props.subject)?.[0]
  if (!prefix) return <>{props.subject}</>
  return (
    <>
      <span class="msg-type">{prefix}</span>
      {props.subject.slice(prefix.length)}
    </>
  )
}

/** File path with a quieter directory, so the file name leads. */
export function PathLabel(props: { path: string }) {
  const cut = props.path.lastIndexOf('/') + 1
  if (cut === 0) return <>{props.path}</>
  return (
    <>
      <span class="path-dir">{props.path.slice(0, cut)}</span>
      {props.path.slice(cut)}
    </>
  )
}
