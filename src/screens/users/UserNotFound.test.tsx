import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { UserNotFound } from './UserNotFound'

/**
 * 本文の `@alice@server` から来る人が多い。誰が見つからなかったのかを言い、
 * その人の SNS のプロフィールへ進めるようにする。
 */
describe('UserNotFound', () => {
  const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')

  it('探したハンドルを出す', () => {
    render(<UserNotFound handle="alice@mastodon.example" />)
    expect(screen.getByRole('heading', { name: 'ユーザーが見つかりません' })).toBeTruthy()
    expect(screen.getByText(/@alice@mastodon\.example のページはありません/)).toBeTruthy()
  })

  it('Fediverse なら、そのサーバーのプロフィールへ中間ページ経由で進める', () => {
    render(<UserNotFound handle="alice@mastodon.example" />)
    expect(href('mastodon.example でプロフィールを開く')).toBe(
      `/external-link?url=${encodeURIComponent('https://mastodon.example/@alice')}`
    )
  })

  it('X なら X のプロフィールへ', () => {
    render(<UserNotFound handle="alice@x.com" />)
    expect(href('X でプロフィールを開く')).toBe(
      `/external-link?url=${encodeURIComponent('https://x.com/alice')}`
    )
  })

  it('Discord は開ける URL が無いので、プロフィールへのボタンを出さない', () => {
    render(<UserNotFound handle="alice@discord.com" />)
    expect(screen.queryByRole('link', { name: /プロフィールを開く/ })).toBeNull()
    expect(href('イベントを探す')).toBe('/events')
  })

  it('ハンドルとして読めなければ、ありふれた文言にする', () => {
    render(<UserNotFound handle="not a handle" />)
    expect(screen.getByText(/存在しないか削除された可能性があります/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: /プロフィールを開く/ })).toBeNull()
  })

  it('Fediverse の書き方（@ 付き）で来ても読める', () => {
    render(<UserNotFound handle="%40Alice%40Mastodon.Example" />)
    expect(screen.getByText(/@alice@mastodon\.example のページはありません/)).toBeTruthy()
  })
})
