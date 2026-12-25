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

/** The one place a rename or copy becomes `old → new`; data keeps both paths. */
export function pathText(file: { path: string; oldPath?: string }): string {
  return file.oldPath ? `${file.oldPath} → ${file.path}` : file.path
}

/** File path with a quieter directory, so the file name leads. */
export function PathLabel(props: { path: string; oldPath?: string }) {
  const text = pathText(props)
  const cut = text.lastIndexOf('/') + 1
  if (cut === 0) return <>{text}</>
  return (
    <>
      <span class="path-dir">{text.slice(0, cut)}</span>
      {text.slice(cut)}
    </>
  )
}
