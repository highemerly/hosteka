import type { Link, Nodes, Parent, PhrasingContent, Root, Text } from 'mdast'

import { parseUserHandle, userProfilePath } from '@/lib/user-handle'

/**
 * 本文（Markdown）の `@alice@server` を、Hosteka のその人のページへのリンクにする。
 *
 * **GFM のメールの自動リンクを組み替える。** GFM は `alice@server` の部分を
 * メールアドレスとして `mailto:` のリンクにし、前の `@` を地の文に残す。
 * そのままだと外へ出るリンク扱いで `/external-link` へ回り、`http`/`https`
 * 以外として弾かれる（押すと不正なリンクの画面になる）。
 *
 * 自前で文字列を拾い直さず、GFM が切り出したものに乗る。コードの中・
 * 書かれたリンクの中では GFM がもともと自動リンクを作らないので、
 * 同じ条件がそのまま効く。
 *
 * **`@` の付かない `alice@server` はメールアドレスとして扱う**（見分けられない）。
 * `foo@alice@server` のように `@` の前に名前の文字が続くものも組み替えない
 * （メンションの書き方ではない）。どちらも `remarkUnlinkEmails` が文字に戻す。
 *
 * その人が Hosteka を使ったことがなければ、飛んだ先は「見つかりません」になる。
 * 書いた時点で確かめる手段が無い（表示のたびに引くと本文の数だけ問い合わせる）。
 */
export function remarkFediverseMentions() {
  return (tree: Root) => {
    visit(tree)
  }
}

/** ユーザー名に使える文字（`USERNAME_PATTERN`）。`@` の直前にこれがあればメンションではない */
const HANDLE_CHAR = /[A-Za-z0-9_.-]$/

const MAILTO = 'mailto:'

function visit(node: Nodes) {
  if (!('children' in node)) return
  const parent = node as Parent
  for (let i = 1; i < parent.children.length; i++) {
    const link = parent.children[i]
    const before = parent.children[i - 1]
    if (link.type !== 'link' || before.type !== 'text') continue
    const handle = mentionOf(link, before)
    if (!handle) continue
    // `@` ごとリンクにする。文字は書かれた通り（大文字もそのまま）、URL だけ正規化する
    const written = link.url.slice(MAILTO.length)
    before.value = before.value.slice(0, -1)
    link.url = userProfilePath(handle)
    link.children = [{ type: 'text', value: `@${written}` }]
  }
  for (const child of parent.children) visit(child)
}

function mentionOf(link: Link, before: Text) {
  if (!link.url.startsWith(MAILTO)) return null
  // 自動リンクだけ。`[連絡先](mailto:...)` と書いたものは書いた通りにする
  const address = link.url.slice(MAILTO.length)
  const [label] = link.children
  if (link.children.length !== 1 || label.type !== 'text' || label.value !== address) return null

  if (!before.value.endsWith('@')) return null
  if (HANDLE_CHAR.test(before.value.slice(0, -1))) return null
  return parseUserHandle(address)
}

/**
 * **メールアドレスはリンクにしない。** GFM が `alice@example.com` を
 * `mailto:` のリンクにするが、外へ出るリンクは中間ページ（`/external-link`）を
 * 通る約束で、あちらは `http`/`https` しか開かない。押すと不正なリンクの
 * 画面になっていた。
 *
 * 自動リンクだけでなく、`[連絡先](mailto:...)` と書いたものも文字に戻す
 * （同じ理由で開けない）。生の HTML の `<a href="mailto:...">` はサニタイザが
 * `href` ごと落とす（`SafeMarkdown` の `protocols`）。
 *
 * **`remarkFediverseMentions` より後に置く。** 先に置くと、メンションに
 * 組み替える前の `mailto:` まで文字に戻してしまう。
 */
export function remarkUnlinkEmails() {
  return (tree: Root) => {
    unlinkEmails(tree)
  }
}

function unlinkEmails(node: Nodes) {
  if (!('children' in node)) return
  const parent = node as Parent
  parent.children = parent.children.flatMap((child) =>
    child.type === 'link' && child.url.toLowerCase().startsWith(MAILTO)
      ? (child.children as PhrasingContent[])
      : [child]
  ) as Parent['children']
  for (const child of parent.children) unlinkEmails(child)
}
