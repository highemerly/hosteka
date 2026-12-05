import Link from 'next/link'

import { ContentPage } from '@/components/content/ContentPage'
import { Button } from '@/components/ui/button'
import { profileUrl } from '@/lib/profile-url'
import { formatUserHandle, parseUserHandle, type UserHandle } from '@/lib/user-handle'

/**
 * ユーザーのページが無いとき。
 *
 * **本文の `@alice@server` から来る人が多い**（`lib/markdown-mentions.ts`）。
 * リンクを作る時点では、その人が Hosteka を使っているかを確かめていない。
 * なので「壊れたページ」に見せず、誰を探して何が無かったのかを言い、
 * その人の SNS のプロフィールへ進めるようにする。
 *
 * **外へは中間ページ（`/external-link`）を挟む。** サーバー名は本文に
 * 誰でも書けるので、ログインで確かめたアカウントの欄とは扱いを分ける。
 *
 * 停止中の人も同じ 404 で来る。ここで見分けない（停止を明かさない）。
 */
export function UserNotFound({ handle }: { handle: string }) {
  const user = parseUserHandle(handle)
  const external = user ? externalProfile(user) : null

  return (
    <ContentPage
      title="ユーザーが見つかりません"
      lead={
        user
          ? `@${formatUserHandle(user)} のページはありません。Hosteka にログインしたことがある人だけがページを持ちます。`
          : 'お探しのユーザーは、存在しないか削除された可能性があります。'
      }
    >
      <div className="flex flex-wrap gap-3">
        {external ? (
          <Button variant="primary" asChild>
            <Link href={`/external-link?url=${encodeURIComponent(external.url)}`}>
              {external.label}でプロフィールを開く
            </Link>
          </Button>
        ) : null}
        <Button variant={external ? 'default' : 'primary'} asChild>
          <Link href="/events">イベントを探す</Link>
        </Button>
      </div>
    </ContentPage>
  )
}

/**
 * 行き先のプロフィール。**プラットフォームはサーバー名から決まる**
 * （X は `x.com`、Discord は `discord.com` に固定。ほかは Fediverse）。
 * Discord は開ける URL が無いので出さない（`lib/profile-url.ts`）。
 */
function externalProfile(user: UserHandle): { url: string; label: string } | null {
  const platform =
    user.server === 'x.com' ? 'twitter' : user.server === 'discord.com' ? 'discord' : 'fediverse'
  const url = profileUrl({ ...user, platform })
  if (!url) return null
  return { url, label: platform === 'twitter' ? 'X ' : `${user.server} ` }
}
