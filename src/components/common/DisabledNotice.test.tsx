import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DisabledNotice } from './DisabledNotice'

/**
 * 管理者が無効化したものを開いたときの札（Issue #11）。
 * 戻す操作は管理画面にしか無いので、そこへの道案内まで含めて確かめる。
 */
describe('DisabledNotice', () => {
  it('イベント: 無効化されていることと、戻す場所（管理画面のイベント一覧）を出す', () => {
    render(<DisabledNotice kind="event" />)

    expect(screen.getByText('このイベントは管理者が無効化しています')).toBeTruthy()
    expect(screen.getByText(/管理者以外には表示されません/)).toBeTruthy()
    expect(
      screen.getByRole('link', { name: '管理画面のイベント一覧' }).getAttribute('href')
    ).toBe('/admin/events')
  })

  it('日程調整: 戻す場所は管理画面の日程調整一覧', () => {
    render(<DisabledNotice kind="pre-event" />)

    expect(screen.getByText('この日程調整は管理者が無効化しています')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: '管理画面の日程調整一覧' }).getAttribute('href')
    ).toBe('/admin/pre-events')
  })
})
