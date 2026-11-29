import { z } from 'zod'

/**
 * 全スキーマ共通の部品。
 *
 * このディレクトリは **isomorphic**（prisma も server-only も import しない）。
 * サーバーの検証とクライアントのフォーム検証が同じ定義を使うため。
 */

/** cuid。Prisma の @default(cuid()) と対応する */
export const cuid = z.string().min(20, 'IDの形式が不正です')

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
})

/** 必須文字列。未入力と空文字の両方を同じ日本語文言で弾く */
export function requiredString(label: string, max: number) {
  return z
    .string({ error: `${label}は必須です` })
    .trim()
    .min(1, `${label}は必須です`)
    .max(max, `${label}は${max}文字以内で入力してください`)
}

/** 任意文字列。空文字は null に正規化する */
export function optionalString(label: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, `${label}は${max}文字以内で入力してください`)
    .nullish()
    .transform((v) => (v ? v : null))
}

export function optionalUrl(label: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, `${label}は${max}文字以内で入力してください`)
    .refine(
      (v) => !v || /^https?:\/\//.test(v),
      `${label}は「https://」または「http://」から始まる有効なURL形式で入力してください`
    )
    .nullish()
    .transform((v) => (v ? v : null))
}

/**
 * 必須のURL。**配列の要素に使う。**
 *
 * `optionalUrl` は `nullish` を返すので、配列に入れると
 * `(string | null)[]` になる。空の行はフォーム側で落としてから送る。
 */
export function requiredUrl(label: string, max: number) {
  return z
    .string({ error: `${label}は必須です` })
    .trim()
    .min(1, `${label}は必須です`)
    .max(max, `${label}は${max}文字以内で入力してください`)
    .refine(
      (v) => /^https?:\/\//.test(v),
      `${label}は「https://」または「http://」から始まる有効なURL形式で入力してください`
    )
}

/**
 * 任意のメールアドレス。空文字は null に正規化する。
 *
 * **小文字化しない。** ローカル部（@ の左）は仕様上 case-sensitive で、
 * 勝手に畳むと届かないアドレスになりうる。ホスト名だけを畳む
 * `normalizeServer`（`src/lib/normalize.ts`）とは別物。
 */
export function optionalEmail(label: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, `${label}は${max}文字以内で入力してください`)
    .refine(
      (v) => !v || z.email().safeParse(v).success,
      `${label}は正しい形式で入力してください`
    )
    .nullish()
    .transform((v) => (v ? v : null))
}

/**
 * `HH:MM`（00:00〜23:59）。**形だけでなく範囲まで見る。**
 *
 * `^\d{2}:\d{2}$` だけだと `25:00` や `23:60` が通る。イベントの時刻は文字列の列に
 * そのまま保存され、読み出すときに `new Date(...)` が Invalid Date になって
 * `toISOString()` が投げる。公開一覧に載ると**一覧を開いた全員が 500 になる**。
 * 読み出し側（`lib/event-datetime.ts` の `safeTime`）も同じパターンで弾く。
 */
export const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** 任意の時刻（`HH:MM`）。空文字は「時刻を指定しない」（undefined）にする */
export function optionalTimeOfDay() {
  return z
    .string()
    .regex(TIME_OF_DAY_PATTERN, '時刻の形式が正しくありません')
    .optional()
    .or(z.literal('').transform(() => undefined))
}

/** 'true' / 'false' の文字列クエリを真偽値として受ける */
export const booleanQuery = z
  .union([z.literal('true'), z.literal('false')])
  .transform((v) => v === 'true')
