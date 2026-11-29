import { beforeEach, describe, expect, it, vi } from 'vitest'

import { prismaMock, resetPrismaMock } from '@/test/contract'

vi.mock('@/lib/prisma', async () => ({
  prisma: (await import('@/test/contract')).prismaMock,
}))

import { validateAccountDeletion } from './account-deletion'

/** findMany / count に渡された where の startDate を取り出す */
function startDateFilters() {
  const hosted = prismaMock.event.findMany.mock.calls[0][0].where.startDate
  const participated =
    prismaMock.eventParticipant.findMany.mock.calls[0][0].where.event.startDate
  const deletedCount = prismaMock.event.count.mock.calls[0][0].where.OR[0].startDate
  return { hosted, participated, deletedCount }
}

beforeEach(() => {
  resetPrismaMock()
  prismaMock.event.findMany.mockResolvedValue([])
  prismaMock.eventParticipant.findMany.mockResolvedValue([])
  prismaMock.event.count.mockResolvedValue(0)
  prismaMock.eventParticipant.count.mockResolvedValue(0)
  prismaMock.preEvent.count.mockResolvedValue(0)
  prismaMock.preEventParticipant.count.mockResolvedValue(0)
  prismaMock.organization.count.mockResolvedValue(0)
  prismaMock.organizationAdmin.count.mockResolvedValue(0)
})

/*
  以前は `new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tokyo' }))`
  を `startDate > now` で比べていた。UTC のサーバーではこの now が9時間先になり、
  日付だけの列（新形式は UTC 0時 = JST 9時）と比べると、**当日のイベントが
  0 時を過ぎると判定から外れて**退会でき、イベントと参加記録が消えた。
*/
describe('validateAccountDeletion の境界', () => {
  it.each([
    ['JST 9/12 の 0:30', '2026-09-11T15:30:00Z'],
    ['JST 9/12 の 12:00', '2026-09-12T03:00:00Z'],
    ['JST 9/12 の 23:59', '2026-09-12T14:59:00Z'],
  ])('%s なら、9/12（JST）開催のイベントで止める', async (_label, now) => {
    await validateAccountDeletion('user_1', new Date(now))

    const { hosted, participated, deletedCount } = startDateFilters()
    const todayStart = new Date('2026-09-11T15:00:00Z') // 9/12 0:00 JST
    expect(hosted).toEqual({ gte: todayStart })
    expect(participated).toEqual({ gte: todayStart })
    // 削除される件数はちょうど裏返し
    expect(deletedCount).toEqual({ lt: todayStart })

    // 日付列の2つの保存形式が、どちらも境界の内側に入る
    const newFormat = new Date('2026-09-12T00:00:00Z') // UTC 0時
    const oldFormat = new Date('2026-09-11T15:00:00Z') // JST 0時
    expect(newFormat >= todayStart).toBe(true)
    expect(oldFormat >= todayStart).toBe(true)
  })

  it('前日（JST）のイベントは止めない', async () => {
    await validateAccountDeletion('user_1', new Date('2026-09-12T03:00:00Z'))
    const { hosted } = startDateFilters()
    expect(new Date('2026-09-11T00:00:00Z') >= hosted.gte).toBe(false)
  })

  it('当日の主催イベントがあれば退会できない', async () => {
    prismaMock.event.findMany.mockResolvedValue([
      { id: 'evt_1', title: '夜の交流会', startDate: new Date('2026-09-12T00:00:00Z') },
    ])

    const result = await validateAccountDeletion('user_1', new Date('2026-09-12T03:00:00Z'))

    expect(result.canDelete).toBe(false)
    expect(result.blockers).toEqual([
      expect.objectContaining({ type: 'hosted_event', eventId: 'evt_1' }),
    ])
  })
})
