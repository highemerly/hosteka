# 開発

## セットアップ

Node.js は `.tool-versions` / `.nvmrc` に従う。

```bash
cp .env.example .env       # 値を埋める（NEXTAUTH_SECRET の注意書きを必ず読むこと）
npm ci
npx prisma generate        # 生成先は src/generated/prisma（postinstall では走らない）
docker compose up -d postgres
npx prisma migrate deploy
npm run seed               # 任意: 初期データ
npm run dev                # http://localhost:3000
```

管理者は `npx tsx scripts/make-admin.ts <username> <server>` で作る（画面からは作れない）。

### 開発用の Postgres の版を変えたとき

開発用の Postgres（`docker-compose.yml`）は本番の共有 Postgres と同じ版（15）に揃えている。版を変えると、
古い版で作った手元のデータ（`.data/postgres`）は起動しなくなる（`database files are incompatible with server`）。
データが要らなければ `.data/postgres` を消して作り直せばよい。残すなら、**古い版が動いているうちに**ダンプを取って入れ直す:

```bash
# 1. 古い版のまま、ダンプと行数を取る（compose の版を書き換えても、動いているコンテナは古い版のまま）
mkdir -p .data/backup
docker compose exec -T postgres pg_dump -U handon_user -d handon_login --no-owner > .data/backup/handon_login.sql

# 2. 止めて、古いデータを別名に退ける（確かめ終わるまで消さない）
docker compose stop postgres
mv .data/postgres .data/postgres-old

# 3. 新しい版で起動し、ダンプを入れる
docker compose up -d --wait postgres
docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U handon_user -d handon_login < .data/backup/handon_login.sql
npx prisma migrate status   # "Database schema is up to date!" になること
```

すでに新しい版で起動しようとして落ちている場合は、古い版を一時的に立ててダンプを取る
（例: `docker run --rm -d --name pg-old -v "$PWD/.data/postgres:/var/lib/postgresql/data" postgres:16` →
`docker exec pg-old pg_dump ...` → `docker stop pg-old`）。

## ブランチと PR

- **main へは直接コミット・push しない。** 変更は必ずブランチを切り、PR → CI 緑 → squash マージで
  取り込む（依存の更新を Renovate の PR で回すので、人の変更も同じ経路に揃える）
- 手元: [.githooks/pre-commit](../.githooks/pre-commit) が main 上のコミットを拒否する。clone ごとに1回有効化する。
  あわせてコミットの作者のメールを GitHub の noreply にする（公開リポジトリなので、ブランチのコミットの作者は
  PR の画面で誰でも見られる。squash のコミットは GitHub の設定のメールになるが、ブランチのコミットは手元の設定のまま残る）:
  ```bash
  git config core.hooksPath .githooks
  git config user.email 3039555+highemerly@users.noreply.github.com
  ```
- サーバー側: GitHub の ruleset（定義は [.github/rulesets/main.json](../.github/rulesets/main.json)）が
  main への push を拒否する
- PR は自分に assign する（`gh pr create --assignee @me`）。Renovate の PR とデプロイの PR も自動で assign される。
  どのリポジトリの PR も github.com/pulls の「Assigned to you」にまとまるので、見落とさない

### ruleset の中身と理由

| ルール | 設定 | 理由 |
|---|---|---|
| PR 必須 | 承認数 0 | 一人運用で、自分の PR は自分で承認できないため |
| マージ方式 | squash のみ＋linear history | 「1変更＝1コミット」の履歴を保つ |
| 必須チェック | `ci-result`（checks / e2e のうち走ったものの結果をまとめたもの） | ブランチへの push で [ci.yml](../.github/workflows/ci.yml) が付ける。ジョブは差分で間引く（下の「CI」）ので、個別に必須にするとスキップされたジョブに結果が付かずマージできなくなる |
| 最新化の強制 | しない（strict=false） | Renovate の PR が並んだとき、1件マージするたびに全件を rebase・再 CI させないため |
| force push・削除 | 禁止 | |
| バイパス | なし（管理者も対象） | |
| 作者の紐づかないコミットの追加承認 | 求めない | 省略すると true が入り、アカウントに紐づかない作者のコミットがあると自分で承認できずマージできなくなる |

ruleset を変えたら JSON を直して反映する（作成時は POST、以降は `gh api repos/highemerly/hosteka/rulesets` で id を引いて PUT）:
```bash
gh api -X POST repos/highemerly/hosteka/rulesets --input .github/rulesets/main.json
gh api -X PUT repos/highemerly/hosteka/rulesets/<id> --input .github/rulesets/main.json
```

## 依存更新（Renovate）

依存は Renovate（GitHub App）が出す PR で上げる。設定は [.github/renovate.json5](../.github/renovate.json5)（各ルールの理由はコメント）。

- **毎週月曜・木曜の 9時前（JST）** にまとめて PR が来る（lockfile の一括更新は月曜のみ）
- **マイナー・パッチは CI（`ci-result`）が緑なら自動でマージされる。** 除くのは、下の表で「手元で」「変更履歴を読む」と
  したもの（next・react・tailwindcss・radix-ui・lucide-react・@tanstack/react-query・prisma 一式・cookies-next・0.x）と、
  タグ時にしか動かないワークフロー（docker-build.yml・tag-release.yml）。PR に1つでも除外の更新が入っていれば手でマージする。
  自動でマージされる PR は assign されない（「Assigned to you」に残るのは手で見るものだけ）
- `node:26-alpine` の digest も、CI が緑なら自動でマージされる（Dockerfile の変更では E2E が本番と同じイメージをビルドして走る）。
  メジャー・lockfile の一括更新は手でマージする
- **メジャーは承認制。** PR は自動では来ず、Issue「Dependency Dashboard」の Pending Approval に並ぶ
  （見送っている理由: eslint 10 は eslint-config-next が使う eslint-plugin-react が未対応、TypeScript 7 は
  typescript-eslint と next typegen の追従待ち）
- Node のメジャーは Dockerfile・CI（setup-node）・`.nvmrc`・`.tool-versions`・`@types/node` が1つの PR にまとまる。
  `@types/node` だけ先に上げると、本番の Node に無い API が typecheck を通ってしまう。`engines` はそのとき手で直す
- まとめて上げるもの: prisma 一式（CLI と client・adapter は同じ版でないと動かない）、react と型定義、next と eslint-config-next
- `node:26-alpine` は digest で固定する。Alpine や Node のパッチは digest 更新の PR として来る
- 対象外: `docker-compose.yml` / `e2e/compose.yml`（DB は本番の共有 Postgres に合わせて手で上げる）

### PR が来たら

自動でマージされなかったもの（assign されて残っているもの）を見る。

1. CI（`ci-result`）が緑か見る。赤なら ruleset でマージできない。依存の更新では checks と e2e が両方走る
2. lockfile の差分を見て、実際に入る版が変わるかを確かめる。PR 本文の変更履歴（Renovate が載せる）を読む
3. 種類に応じて確認を足す。**CI が見ているのは unit・lint・型と、E2E（本番イメージで主要なページが開けるか、
   Mastodon / Misskey のログインと投稿が偽サーバー相手に通るか）まで。Discord と X のログイン、見た目と操作は見ていない**:

   | 種類 | 例 | マージ前の確認 |
   |---|---|---|
   | 型定義・開発ツール | `@types/*`・eslint・typescript・vitest・testing-library・jsdom・@playwright/test | CI 緑ならマージ（マイナー・パッチは自動） |
   | テストが本物を通るもの | jose（JWT）・ics（カレンダー）・zod・react-markdown / rehype-* | CI 緑ならマージ（マイナー・パッチは自動） |
   | ベースイメージ | `node:26-alpine` の digest | CI 緑ならマージ（自動）。E2E が本番と同じイメージで起動・主要ページ・ログインと投稿まで通す |
   | ビルドと表示 | next・react・tailwindcss・radix-ui・lucide-react・@tanstack/react-query | E2E 緑で本番ビルド・起動・主要ページまでは確認済み。見た目と操作は手元で |
   | DB | prisma 一式 | ユニットテストはモック。E2E が空の DB に SQL を当てて API が応答するところまで。書き込みは手元で |
   | 0.x のもの | class-variance-authority・@tailwindcss/typography・server-only | 0.x はマイナーでも互換を崩すことが多いのに Renovate はメジャー扱いしない。変更履歴を読む |
   | ログイン・投稿に関わるもの | cookies-next | E2E 緑で Mastodon / Misskey のログインと投稿までは確認済み。Discord・X は手元で |
   | タグ時にしか動かない Actions | docker/login-action・docker/metadata-action・peter-evans/create-pull-request | PR の CI では動かない。次のリリースの docker-build.yml で初めて動く |
4. squash マージする
5. 手元で入れ直す（自動でマージされたものも含め、作業を始める前に。`npm ci` は生成済みの Prisma クライアントごと
   node_modules を消すので generate も要る）:
   ```bash
   git switch main && git pull
   npm ci
   npx prisma generate
   ```
   `.tool-versions` の node が上がったときは `asdf install` も行う

### 承認待ち（メジャー）の片付け方

- 着手するときに Dashboard のチェックを入れる → PR が作られる。一度に多く承認せず1つずつ
- CI が落ちたら、その Renovate のブランチ（`renovate/...`）に直接コミットを足して直す。人のコミットが入った
  ブランチは Renovate が以後書き換えない

### その他

- 今は要らない更新: PR を閉じる（その版は作り直されない。次の版が出れば再び PR になる）。恒久的に止めるなら renovate.json5 にルールを足す
- セキュリティ修正: Dependabot alerts（リポジトリの設定で有効。Dependabot 自身の PR は無効のまま）に載ったものは、
  Renovate がスケジュールと公開からの3日待ちを待たずに PR を作る（題名の末尾に `[SECURITY]`）。自動マージの対象かどうかは
  通常と同じ。**マージしても本番には入らないので、マージしたらパッチ版をリリースする**
- その他の急ぐ更新: Dashboard の Awaiting Schedule でチェックを入れると、スケジュールを待たずに PR が作られる
- 手元で `npm update` はしない（Renovate の PR とぶつかる）。依存の追加はブランチを切って PR で

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | 本番ビルド |
| `npm test` | ユニットテスト（vitest, 1回実行） |
| `npm run test:watch` | ユニットテスト（watch） |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run openapi` | `openapi.json` を作り直す |
| `npm run seed` / `seed:dummy` | シード投入 |
| `npm run deploy:migrate` | `prisma migrate deploy` |

**変更後は `npm test` / `npm run lint` / `npm run typecheck` の3つを通すこと。** これが CI のゲートと同一。

## CI

[ci.yml](../.github/workflows/ci.yml) が main 以外のブランチへの push で、**差分が影響しうるジョブだけ**を回す。
判定は [ci-targets.sh](../.github/scripts/ci-targets.sh)（main との merge-base からの差分ファイルで決める。
`.github/scripts/ci-targets.sh <ブランチ名>` で手元でも試せる）。

| 変更 | checks（vitest / eslint / tsc） | e2e |
|---|---|---|
| `src/**`・依存（package.json・lockfile）・Dockerfile・next.config・prisma など、下に無いもの全部 | ✓ | ✓ |
| `e2e/**` | ✓ | ✓ |
| ワークフロー（checks.yml / e2e.yml） | そのワークフローのジョブだけ | 同左 |
| ドキュメント（`*.md`・`docs/**`）・`.claude/**`・`.githooks/**`・ruleset・Renovate 設定・LICENSE・docker-build.yml | – | – |
| `release/*` ブランチ（バージョンの bump だけ） | – | – |

- 結果は `ci-result` に集まる（main の必須チェックはこれだけ）。成功とスキップは通し、失敗とキャンセルは落とす
- **main への push では回さない。** マージ前に同じ中身をブランチで通しているため
- **タグ push（リリース）では全部回す。** [docker-build.yml](../.github/workflows/docker-build.yml) が
  checks をビルドと並べて回し、E2E は push したイメージそのもので回す。全部が緑のときだけデプロイの PR を出す。
  ブランチで省いた検査で壊れていた場合は、ここで止まる
- イメージのビルドは、タグのビルドがレジストリに積む `buildcache` をブランチの E2E も読む

## E2E

ブランチで、本番と同じイメージをビルドし、使い捨ての Postgres と偽 Fediverse サーバーと一緒に起動して
Playwright を回す（[e2e.yml](../.github/workflows/e2e.yml)。イメージは push しない）。
**画面の操作（クリック・入力）とリトライは入れない。** ブラウザではページが開けて JS の例外と CSP 違反が
無いことだけを見て、それ以外は API を直接呼ぶ（ページ内の fetch）。

| ファイル | 見ること |
|---|---|
| [smoke.spec.ts](../e2e/smoke.spec.ts) | 未ログインの主要なページが開けて JS の例外が出ない、API が空の DB で応答する、キャッシュのヘッダ |
| [og.spec.ts](../e2e/og.spec.ts) | イベントの OG 画像が版付きの絶対URLで載り、1200×630 の PNG を長く持たせる。版が違えばリダイレクト。非公開とイベント以外のページには共通の画像（`/og/default`） |
| [visibility.spec.ts](../e2e/visibility.spec.ts) | 非公開のイベント・日程調整は、未ログインには API も画面も head（題名・説明・OGP）も出ない |
| [fediverse.spec.ts](../e2e/fediverse.spec.ts) | 偽の Mastodon / Misskey 相手に、ログイン・権限の頼み方・前のトークンの失効（Misskey）・投稿・予約投稿・権限不足の返し方。ログイン後の主要なページ |

- **偽 Fediverse サーバー**（[e2e/fakeverse/server.mjs](../e2e/fakeverse/server.mjs)）: 標準ライブラリだけで書き、
  受けたリクエストを記録する。テストは管理用の口（:58080）から取り出して、本物のクライアントが送るものと同じものが
  届いたかを見る。TEST-NET（198.51.100.0/24）に置く（外向きの通信のガードはプライベートアドレスを断るが、TEST-NET は通す）。
  証明書は毎回 [gen-certs.sh](../e2e/fakeverse/gen-certs.sh) が作り、アプリは `NODE_EXTRA_CA_CERTS` で信頼する
- ログインは認可画面を通さず、認可 URL からコールバックの URL を組み立てて開く。Cookie は Secure 付きなので
  ブラウザに任せる（localhost を安全な接続として扱うのはブラウザだけ）
- **Discord と X は確かめていない。** 宛先が固定（discord.com・api.x.com）で、偽サーバーに向けるには本番の
  コードに抜け道が要るため
- マイグレーションは SQL を psql で流す（本番イメージは Prisma の CLI を積まない）
- E2E の結果も `ci-result` に入る（＝落ちたらマージできない）

手元でも同じ手順で動く:
```bash
npx playwright install chromium     # 初回だけ
e2e/fakeverse/gen-certs.sh
docker compose -f e2e/compose.yml up -d --build --wait
docker compose -f e2e/compose.yml exec -T postgres sh /migrate.sh
npx playwright test -c e2e/playwright.config.ts
docker compose -f e2e/compose.yml down -v
```

## リリース

1. **Actions の画面の「Tag a release」で出す**（[tag-release.yml](../.github/workflows/tag-release.yml)）。
   上げ方（patch・minor・major）を選んで main で実行すると、前回のタグから次の版を計算して main の先頭に
   タグを打ち、docker-build.yml を呼ぶ。手元からでも同じ:
   ```bash
   gh workflow run tag-release.yml --ref main -f bump=patch
   ```
   - **版はタグだけに持つ**（package.json に `version` を書かない。アプリは版を読んでいない）。bump の PR は要らない
   - 前回のタグからコミットが無ければ止まる。main 以外から実行しても止まる
   - 手元でタグを打って push しても同じことが起きる（`git tag -a vX.Y.Z -m vX.Y.Z && git push origin vX.Y.Z`。
     タグは ruleset の対象外）。注釈付きにするのは、打った時刻がアプリ内のリリースノートの時刻になるため

   | 上げ方 | いつ |
   |---|---|
   | patch | 修正と依存の更新だけ |
   | minor | 新しい機能（利用者・運用者から見てできることが増えた） |
   | major | 互換性を崩す |

2. [docker-build.yml](../.github/workflows/docker-build.yml) が動く:
   1. **検査を全部回す**（ブランチで差分により省いたものも）。checks はビルドと並走し、
      E2E は **push したイメージそのもの**で回す（作り直したイメージで通っても、デプロイするものの確認にならない）
   2. アプリ内のリリースノートを PR 本文から作り（下の「アプリ内のリリースノート」）、
      イメージを `X.Y.Z`・`X.Y`・`latest` で GHCR へ push する。ビルドのときに公開URL（`PUBLIC_URL`）を
      `NEXTAUTH_URL` として渡す（静的なページにリンクカードの画像の絶対URLを焼き込むため）。**イメージは検査の結果を待たずに push され、
      `latest` も動く。本番は版を固定していて、`latest` はデプロイに使わない**
   3. 全部が緑のときだけ **GitHub Release** を作る（タグごと・パッチも含む）。Release がある版＝デプロイしてよい版
   4. 同じ条件で、マニフェストのリポジトリ（非公開）へ「Update hosteka to X.Y.Z」の PR を出す（ラベル `app-update`）
3. **マニフェストのリポジトリの PR のマージがそのまま本番へのデプロイになる**（Flux が約1分で反映）。
   あちらには必須チェックが無いので、CI が緑かを目で見てからマージする

### シークレット

マニフェストのリポジトリの名前とパスは**ワークフローに書かない**。このリポジトリは公開で、
ワークフローのファイルも Actions のログも誰でも読める（シークレットの値はログで `***` に伏せられる）。

| シークレット | 中身 |
|---|---|
| `K8SG1_REPO` | マニフェストのリポジトリ（`owner/name`） |
| `K8SG1_MANIFEST_PATHS` | 書き換える prd のマニフェストのパス（スペース区切り） |
| `K8SG1_PAT` | マニフェストのリポジトリへ PR を出すトークン（Contents と Pull requests の Read and write） |

### GitHub Release のノート

GitHub の自動生成（前回のタグからマージされた PR の一覧と Full Changelog・英語）。分類は
[.github/release.yml](../.github/release.yml) で、Renovate の PR（`dependencies` ラベル）を
`Dependencies` に、それ以外を `Changes` に分ける。同じノートをデプロイの PR の本文にも使う。

- **前回のタグを明示している**（`previous_tag_name`）。省くと GitHub は前回の「Release」を起点にするが、
  v2.0.1 以前は Release を作っていない
- `.github/release.yml` は、ノートを作る対象のコミット（タグの位置）から読まれる

### アプリ内のリリースノート

`/release-notes` は日本語・利用者向け。GitHub Release（英語・PR の題名の一覧）とは読み手が違うので、
文面は使い回さず、**同じ PR の集まりから本文の `release-note` ブロックを取る**。

````md
```release-note
add: 日程調整： SNS に URL を貼ったときのリンクカードに画像を表示
fix: イベント： 参加者一覧から主催者や作成者をキャンセルできてしまう問題を修正
```
````

- 種別は `add`（追加）・`change`（変更）・`remove`（削除）・`fix`（修正）。1行が1項目。書き方は今までのノートに揃える
- **ブロックの無い PR は「その他軽微な修正」の1行にまとまる**（`ci`・`docs`・`test` の PR は数えない）。
  利用者に見えない変更は書かなくてよい。**空のブロック**は「載せるものも、軽微な修正もない」の明示
- 同じ文は版の中で1行にまとまる（セキュリティの修正が何件あっても「セキュリティ改善」は1行）
- 載せるものが1つも無い版は出さない
- **組み立てはタグのビルド**（docker-build.yml が [scripts/release-notes.ts](../scripts/release-notes.ts) を呼び、
  `src/screens/content/release-notes-generated.json` を上書きしてからイメージを作る）。
  リポジトリのその JSON は空の配列のままにしておく。版ごとに何が載ったかはジョブのサマリーに出る
- **毎回全部の版を作り直す。** 文言を直したければ PR 本文を直す（次のリリースで反映される）
- 時刻は Tag a release の注釈付きのタグを打った時刻。本番に出た時刻（マニフェストの PR のマージ）ではない
- **イメージに焼き込み、実行時に GitHub から読まない。** Release がある版は「デプロイしてよい版」で、
  デプロイ済みとは限らない。実行時に読むと、まだ出ていない版の変更が載る
- 2.0.5 までは [release-notes-legacy.ts](../src/screens/content/release-notes-legacy.ts) に手で書いてある
  （スクリプトはそれより新しいタグだけを作る）

### マイグレーション

**マイグレーションは自動では走らない。** デプロイの PR に `requires-migration` が付いていたら、
DB のバックアップを取り、手元から本番の DB へ `npm run deploy:migrate` を当ててから PR をマージする
（順番は「マイグレーション → イメージ差し替え」）。本番の DB への繋ぎ方は、マニフェストのリポジトリの手順書にある。

**列やテーブルを消すマイグレーションは2回に分ける。** 当ててから差し替えるまでの間、
古いコードが消えた列を読んで止まる。それを読まない版を先に出してから当てる。

### うまくいかないとき

- **デプロイの PR が出ない**: `create-k8s-pr` のログを見る。マニフェストの `image:` の行が書き換わらなかった
  （マニフェストの書式が変わった）ときは、わざと赤で止めている。検査が赤なら、そもそも `release` と
  `create-k8s-pr` は動かない
- **途中で落ちた（一時的な失敗）**: Actions の画面で、その実行を Re-run する。手で docker-build.yml を
  走らせる口（`workflow_dispatch`）は置いていない（任意のブランチ・任意の名前でデプロイの PR まで出せてしまうため）
- **Tag a release が起動時に落ちる**: 呼ぶ側（tag-release.yml の `release` ジョブ）の `permissions` が、呼ばれる側の
  ジョブが使う権限の和になっているかを見る（`contents: write`・`packages: write`）
