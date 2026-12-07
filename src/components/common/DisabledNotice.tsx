import Link from 'next/link'
import { Ban } from 'lucide-react'

import { Notice } from '@/components/common/Notice'

const KIND = {
  event: { noun: 'イベント', admin: '/admin/events' },
  'pre-event': { noun: '日程調整', admin: '/admin/pre-events' },
} as const

/**
 * 管理者が無効化したものを、管理者が開いたときの札（Issue #11）。
 *
 * **普通のページと見分けられるようにする。** 管理者は無効化したものも
 * 詳細を開ける（見直して戻せるように）。札が無いと、参加者にも
 * 見えているページだと取り違える。管理画面の一覧と通報の詳細には
 * 既に「無効化」の札が出ているので、詳細ページだけが抜けていた。
 *
 * **管理者にしか出ない。** 無効化したものは管理者以外には「見つかりません」を
 * 返すので（`hideDisabledFromNonAdmins`）、`isDisabled` が true の詳細を
 * 受け取るのは管理者だけ。ここで管理者かどうかを見直す必要は無い。
 *
 * 赤（danger）にするのは、参加者からは見えていないという、読まずに
 * 進むと困る状態だから。戻す操作は管理画面に1つだけ置き、ここには
 * 道案内だけを書く（操作の置き場所を増やさない）。
 */
export function DisabledNotice({
  kind,
  className,
}: {
  kind: keyof typeof KIND
  className?: string
}) {
  const { noun, admin } = KIND[kind]
  return (
    <Notice
      tone="danger"
      icon={<Ban className="size-4" />}
      title={`この${noun}は管理者が無効化しています`}
      className={className}
    >
      管理者以外には表示されません（URL を開いても「見つかりません」になります）。戻すときは
      <Link href={admin} className="text-primary underline underline-offset-2 hover:no-underline">
        管理画面の{noun}一覧
      </Link>
      から有効化してください。
    </Notice>
  )
}
