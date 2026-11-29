import { describe, expect, it } from 'vitest'

import { planOptionGroupSync, type ExistingOptionGroup } from './option-group-sync'

const meal: ExistingOptionGroup = {
  id: 'g-meal',
  title: '食事',
  options: [
    { id: 'o-meat', name: '肉' },
    { id: 'o-fish', name: '魚' },
    { id: 'o-veg', name: '野菜' },
  ],
}

describe('planOptionGroupSync', () => {
  /*
    以前は並び位置で突き合わせていて、「肉」を消すと肉の行が「魚」に改名され、
    肉を選んだ人が魚を選んだことになっていた。
  */
  it('途中の選択肢を消しても、残りは自分の行に当たる', () => {
    const plan = planOptionGroupSync(
      [meal],
      [
        {
          id: 'g-meal',
          title: '食事',
          options: [
            { id: 'o-fish', name: '魚' },
            { id: 'o-veg', name: '野菜' },
          ],
        },
      ]
    )

    expect(plan.groups).toEqual([
      { existingId: 'g-meal', options: [{ existingId: 'o-fish' }, { existingId: 'o-veg' }] },
    ])
    expect(plan.deleteOptionIds).toEqual(['o-meat'])
    expect(plan.deleteGroupIds).toEqual([])
  })

  it('途中の見出しを消しても、残りの見出しは自分の行に当たる', () => {
    const drink: ExistingOptionGroup = {
      id: 'g-drink',
      title: '飲み物',
      options: [{ id: 'o-beer', name: 'ビール' }],
    }
    const plan = planOptionGroupSync(
      [meal, drink],
      [{ id: 'g-drink', title: '飲み物', options: [{ id: 'o-beer', name: 'ビール' }] }]
    )

    expect(plan.groups).toEqual([
      { existingId: 'g-drink', options: [{ existingId: 'o-beer' }] },
    ])
    expect(plan.deleteGroupIds).toEqual(['g-meal'])
    // 見出しごと消えるものは cascade に任せる
    expect(plan.deleteOptionIds).toEqual([])
  })

  it('ID があれば名前を変えても同じ行（回答は残る）', () => {
    const plan = planOptionGroupSync(
      [meal],
      [
        {
          id: 'g-meal',
          title: 'ごはん',
          options: [
            { id: 'o-meat', name: '牛肉' },
            { id: 'o-fish', name: '魚' },
            { id: 'o-veg', name: '野菜' },
          ],
        },
      ]
    )

    expect(plan.groups[0].existingId).toBe('g-meal')
    expect(plan.groups[0].options.map((o) => o.existingId)).toEqual([
      'o-meat',
      'o-fish',
      'o-veg',
    ])
    expect(plan.deleteOptionIds).toEqual([])
  })

  it('並べ替えても ID で当たる', () => {
    const plan = planOptionGroupSync(
      [meal],
      [
        {
          id: 'g-meal',
          title: '食事',
          options: [
            { id: 'o-veg', name: '野菜' },
            { id: 'o-meat', name: '肉' },
            { id: 'o-fish', name: '魚' },
          ],
        },
      ]
    )

    expect(plan.groups[0].options.map((o) => o.existingId)).toEqual([
      'o-veg',
      'o-meat',
      'o-fish',
    ])
  })

  it('新しく足した選択肢と見出しは作る', () => {
    const plan = planOptionGroupSync(
      [meal],
      [
        {
          id: 'g-meal',
          title: '食事',
          options: [
            { id: 'o-meat', name: '肉' },
            { id: 'o-fish', name: '魚' },
            { id: 'o-veg', name: '野菜' },
            { name: 'なし' },
          ],
        },
        { title: '飲み物', options: [{ name: 'ビール' }] },
      ]
    )

    expect(plan.groups[0].options[3]).toEqual({ existingId: null })
    expect(plan.groups[1]).toEqual({ existingId: null, options: [{ existingId: null }] })
  })

  /*
    ID を送らない古い画面（デプロイ直後に開いたままのタブ）。名前で当てるので、
    消した選択肢の回答が別の選択肢へ付け替わることはない。
  */
  describe('ID が無いとき（古い画面）', () => {
    it('名前で当てる。途中を消しても取り違えない', () => {
      const plan = planOptionGroupSync(
        [meal],
        [{ title: '食事', options: [{ name: '魚' }, { name: '野菜' }] }]
      )

      expect(plan.groups).toEqual([
        { existingId: 'g-meal', options: [{ existingId: 'o-fish' }, { existingId: 'o-veg' }] },
      ])
      expect(plan.deleteOptionIds).toEqual(['o-meat'])
    })

    it('名前を変えたものは作り直しになる（別の行へは当てない）', () => {
      const plan = planOptionGroupSync(
        [meal],
        [{ title: '食事', options: [{ name: '牛肉' }, { name: '魚' }, { name: '野菜' }] }]
      )

      expect(plan.groups[0].options.map((o) => o.existingId)).toEqual([
        null,
        'o-fish',
        'o-veg',
      ])
      expect(plan.deleteOptionIds).toEqual(['o-meat'])
    })
  })

  it('ID の段を先に済ませる。名前で先に取られて、ID を持つ項目が行を失わない', () => {
    // 「肉」を「魚」に改名し、新しく「肉」を足した（新しいほうは ID なし・前に並ぶ）
    const plan = planOptionGroupSync(
      [{ id: 'g', title: '食事', options: [{ id: 'o-meat', name: '肉' }] }],
      [{ id: 'g', title: '食事', options: [{ name: '肉' }, { id: 'o-meat', name: '魚' }] }]
    )

    expect(plan.groups[0].options.map((o) => o.existingId)).toEqual([null, 'o-meat'])
  })

  it('別のイベントや別の見出しの ID は当てない', () => {
    const drink: ExistingOptionGroup = {
      id: 'g-drink',
      title: '飲み物',
      options: [{ id: 'o-beer', name: 'ビール' }],
    }
    const plan = planOptionGroupSync(
      [meal, drink],
      [
        // 食事の見出しへ、飲み物の選択肢の ID を持ち込んだ
        { id: 'g-meal', title: '食事', options: [{ id: 'o-beer', name: 'ビール' }] },
        { id: 'g-other-event', title: '飲み物', options: [{ id: 'o-beer', name: 'ビール' }] },
      ]
    )

    expect(plan.groups[0]).toEqual({ existingId: 'g-meal', options: [{ existingId: null }] })
    // 見出しの ID は知らないものなので、名前で飲み物に当たる
    expect(plan.groups[1]).toEqual({ existingId: 'g-drink', options: [{ existingId: 'o-beer' }] })
    expect(plan.deleteOptionIds).toEqual(['o-meat', 'o-fish', 'o-veg'])
  })

  it('全部消したら全部の見出しを消す', () => {
    const plan = planOptionGroupSync([meal], [])
    expect(plan).toEqual({ groups: [], deleteGroupIds: ['g-meal'], deleteOptionIds: [] })
  })
})
