/**
 * イベントを編集したときの、既存のオプション（見出しと選択肢）との突き合わせ。
 *
 * **並び位置で突き合わせてはならない。** 以前は displayOrder で突き合わせて
 * 名前を上書きしていた。[肉, 魚] から「肉」を消すと、肉の行（肉を選んだ人の
 * 回答が付いている）が「魚」に改名され、魚の行が消えていた。肉を選んだ人は
 * 魚を選んだことになり、魚を選んだ人の回答は消える。主催者には何も見えない。
 *
 * 突き合わせの順:
 *   1. **ID**（編集画面は取得した ID をそのまま送り返す）
 *   2. ID が無いもの・この見出しに無い ID は、**名前**（見出しはイベントの中で、
 *      選択肢は見出しの中で重ならないことをスキーマが保証している）
 *   3. どちらにも当たらなければ新しく作る
 * どこにも当たらなかった既存の行は消す（cascade で、その選択肢の回答も消える）。
 *
 * 名前で当てるのは、ID を送らない古い画面（デプロイ直後に開いたままのタブ）の
 * ため。古い画面で名前を変えると「消して作り直す」になり回答は消えるが、
 * **別の選択肢へ付け替わることはない。**
 */

export type ExistingOptionGroup = {
  id: string
  title: string
  options: { id: string; name: string }[]
}

export type IncomingOptionGroup = {
  id?: string
  title: string
  options: { id?: string; name: string }[]
}

export type OptionGroupSyncPlan = {
  /** 送られてきた見出しと同じ並び。`existingId` が null なら新しく作る */
  groups: { existingId: string | null; options: { existingId: string | null }[] }[]
  /** 消す見出し（中の選択肢も cascade で消える） */
  deleteGroupIds: string[]
  /** 残す見出しの中で消す選択肢 */
  deleteOptionIds: string[]
}

/**
 * `items` を `candidates` に当てる。1つの候補は1回しか使わない。
 * ID で当てる段を全部終えてから名前の段に入る（先に名前で取られると、
 * 後ろの ID を持った項目が自分の行を失う）。
 */
function match<C extends { id: string }>(
  items: { id?: string; key: string }[],
  candidates: C[],
  keyOf: (c: C) => string
): (C | null)[] {
  const unclaimed = new Map(candidates.map((c) => [c.id, c]))
  const result: (C | null)[] = items.map(() => null)

  items.forEach((item, i) => {
    const hit = item.id ? unclaimed.get(item.id) : undefined
    if (hit) {
      result[i] = hit
      unclaimed.delete(hit.id)
    }
  })

  items.forEach((item, i) => {
    if (result[i]) return
    const hit = [...unclaimed.values()].find((c) => keyOf(c) === item.key)
    if (hit) {
      result[i] = hit
      unclaimed.delete(hit.id)
    }
  })

  return result
}

export function planOptionGroupSync(
  existing: ExistingOptionGroup[],
  incoming: IncomingOptionGroup[]
): OptionGroupSyncPlan {
  const matchedGroups = match(
    incoming.map((g) => ({ id: g.id, key: g.title })),
    existing,
    (g) => g.title
  )

  const deleteOptionIds: string[] = []
  const groups = incoming.map((group, gi) => {
    const existingGroup = matchedGroups[gi]
    if (!existingGroup) {
      return { existingId: null, options: group.options.map(() => ({ existingId: null })) }
    }

    const matchedOptions = match(
      group.options.map((o) => ({ id: o.id, key: o.name })),
      existingGroup.options,
      (o) => o.name
    )
    const kept = new Set(matchedOptions.flatMap((o) => (o ? [o.id] : [])))
    for (const option of existingGroup.options) {
      if (!kept.has(option.id)) deleteOptionIds.push(option.id)
    }

    return {
      existingId: existingGroup.id,
      options: matchedOptions.map((o) => ({ existingId: o?.id ?? null })),
    }
  })

  const keptGroups = new Set(matchedGroups.flatMap((g) => (g ? [g.id] : [])))
  const deleteGroupIds = existing.filter((g) => !keptGroups.has(g.id)).map((g) => g.id)

  return { groups, deleteGroupIds, deleteOptionIds }
}
