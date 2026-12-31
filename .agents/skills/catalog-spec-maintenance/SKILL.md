---
name: catalog-spec-maintenance
description: スロログ（slot-companion）の機種プリセットカタログ（data/presets/*.json）、週刊ニュースレター（data/news.json）、および来店スケジュール（data/visits.json）を作成・更新する際の共通品質ガイドライン。
---

# カタログ詳細スペック・ニュースレター保守ガイドライン

## 1. 記述トーンの原則（客観表記の徹底）
- **事実・数値・仕様・公式／解析サイト上の示唆内容のみ**を簡潔に記載する。
- **主観的な立ち回りアドバイス表現は記載しない**。
  - NG 例：「全ツッパ推奨」「絶対続行」「即ヤメ厳禁」「朝イチ最優先」「状況を見て押し引き」「過信は禁物」「甘い」
  - OK 例：「AT当選まで上位CZまたは上位AT突入濃厚」「次回天国モード（100G＋α以内CZ）濃厚」「設定変更時は天井が495G＋α・最大4周期に短縮」

## 2. `quickSpec` 標準構造
```json
{
  "updatedAt": "YYYY-MM-DD",
  "tags": ["スマスロAT", "純増約4.0枚", "リセ天井短縮"],
  "specType": "AT / 純増約4.0枚 / 50枚あたり約31G",
  "coinPrice": "約3.5円（設定1）",
  "firstHit": "CZ 1/262.6(設1)〜1/203.7(設6) / AT 1/394.4(設1)〜1/261.3(設6)",
  "payoutOrBorder": "97.9%(設1)〜114.9%(設6)",
  "ceilingAndQuit": "要約テキスト（aimPoints未対応箇所や検索用）",
  "aimPoints": [
    { "label": "通常天井", "value": "999G＋α / 最大6周期", "note": "補足仕様" },
    { "label": "リセット恩恵", "value": "650G＋α / 最大4周期", "note": "短縮条件" },
    { "label": "狙い目（等価目安）", "value": "AT後 620G〜", "note": "期待値・周期目安" },
    { "label": "やめどき", "value": "状態確認 / 1周期目消化後", "note": "引き戻し・示唆確認" }
  ],
  "settingTableLabels": {
    "firstHit": "AT初当り",
    "subProb": "CZ / 特徴確率",
    "payout": "機械割"
  },
  "settingTable": [
    { "setting": 1, "firstHit": "1/359.5", "subProb": "20.3%", "payout": "97.9%" }
  ],
  "settingHints": [
    {
      "category": "AT終了画面 / トロフィー示唆",
      "items": [
        { "trigger": "虹トロフィー", "meaning": "設定6 濃厚", "tier": "confirm" },
        { "trigger": "金トロフィー", "meaning": "設定4以上 濃厚", "tier": "confirm" },
        { "trigger": "特定画面", "meaning": "高設定示唆（強）", "tier": "high" },
        { "trigger": "モード画面", "meaning": "通常B以上示唆", "tier": "mode" },
        { "trigger": "デフォルト", "meaning": "基本パターン", "tier": "default" }
      ]
    }
  ],
  "keyMetrics": [
    "主要な小役確率や設定差の要点（最大12件）"
  ],
  "detailSections": [
    {
      "title": "モード・テーブル・特殊仕様",
      "items": [
        { "label": "項目名", "text": "客観的な仕様・確率・条件の説明" }
      ]
    }
  ]
}
```

### `settingHints[].items[].tier` の使い分け
- `confirm`: 特定設定以上が確定・濃厚となるパターン（例: 設定2/4/5/6確定、666OVER 等）
- `high`: 高設定示唆（強・弱）、偶数/奇数濃厚・示唆、特定条件下で設定濃厚
- `mode`: 天国・通常B・引き戻し・ライバルモードなどモード・周期示唆
- `default`: デフォルトやその他基本パターン

## 3. 既存データ保護・`counterDefs` 連動更新・外部URLルール
- 既存エントリの `catalogId`, `category`, `name`, `aliases`, `maker`, `releaseMonth`, `infoUrls`, `counterDefs` は破壊・削除しない（既存カウンターIDの削除・改変も避け、追加時は末尾へ追記する）。
- `counterDefs[].label` に「初当り」を含めない（`build-preset-catalog.mjs` でエラーになる）。
- `counterDefs[].icon` は有効なアイコンID（`cherry` / `watermelon` / `bell` / `grape` / `replay` / `chance` / `seven` / `bar` / `cz` / `screen` / `star` / `trophy` / `miss` / `medal`）のみを使用する。
- **ニュース・最新解析追加時の `counterDefs` 連動更新ルール（必須）**：
  - ニュース（`data/news.json`）や最新解析で**実戦中にカウント可能な設定差**（ポイントMAX時のCZ当選率、特定小役確率、特定契機からの直撃・ゾーン当選率、CZ/ジャッジメント突破率、特定終了画面の出現率、駆け抜け時のモード移行率など）が新たに判明した場合は、`quickSpec` の更新だけでなく**該当機種の `counterDefs` にもカウンター項目をあわせて追加・更新する**。
  - パターン別に設定差がある抽選（例：ポイント種別ごとのMAX時CZ当選率など）は、各パターンを個別の `kind: "rate"` 項目として追加し、合算値も有用な場合は共通の `combineGroup` を付与する。
  - 各 `counterDefs` の `referenceText` には、判明した設定別の参考数値と `【数え方】...` を客観的かつ簡潔に記載する。
- 不明・未発表の数値は捏造せず、そのフィールドや行を省略する。
- **外部解析URL（`infoUrls.chonborista` / `infoUrls.dmm`）について**：実際にアクセスして実在および機種ページへの到達を確認できたURLのみ記載する。推測や未確認のURLは**絶対に記載せず省略**する（省略すればアプリ側が自動で機種名検索URLへフォールバックし、404を防止できる）。
- 新規追加・変更した URL がある場合は、`npm run urls:check` を実行して実ページ到達・タイトル一致を確認すること。

## 4. `data/news.json`（パチスロニュース）の掲載基準
- **表示仕様（`NewsSubPage`）**：
  - ニュースは専用フルページ（特集ヒーローヘッダー＋アイコン付き折りたたみリスト＋左右横スライド号移動＋バックナンバー）で表示される。
  - 折りたたみ前の初期状態では `sections[].title`（セクション見出し）と各 `items[].headline` のみが表示されるため、**見出しだけで何の機種・何の情報かひと目で分かる簡潔さ**を意識する。
  - 各号の `title` は「2026年12月下旬 新台導入＆最新設定差速報」のような事務的な題名ではなく、**「新台速報！東京喰種の設定差が判明＆注目のバジリスクⅣ導入」のように、その号の目玉機種や注目トピックがひと目で伝わる記事らしい特集見出し**にする。
- **書く内容（パチスロ界の新情報のみ）**：
  - 新台の導入予定・全国導入スケジュール
  - メーカー公式発表（公式サイト・公式Q&A・公式X等）や最新解析で新たに判明した設定差・確定演出・スペック情報
  - 検定通過や業界トピック
- **書かない内容**：
  - アプリの機能追加・UI変更・不具合修正・カタログ整備完了報告などのパッチノート的内容は `data/news.json` に**絶対に記載しない**（それらは `src/data/changelog.ts` に記載する）。
- **詳細記事フォーマット（`sections[].items[]`）**：
  - 必須：`headline`（見出し）、`detail`（要約・リード文）
  - 任意（重要トピック・設定差速報では積極的に記載）：
    - `paragraphs`（`string[]`）：記事本文の追加段落（2〜4段落程度で、仕様・設定差の要点・恩恵等を客観的に詳述）
    - `table`（`{ caption?: string, headers: string[], rows: string[][] }`）：設定別の突破率・確率・機械割などの比較表（未発表・不明な値は捏造せず `"-"` とする）
    - `sourceUrl`（`http://` または `https://` の参照元URL）と `sourceLabel`（例：`"元記事を見る（サイト名）"`）：**原則すべての記事（新台・解析・トピック）に記載する**。調査時に参照した公式・解析ページの直リンクを優先し、複数サイト統合や直リンクがない場合は検索用URLを記載する（URLの捏造は禁止）。
    - `catalogId`（カタログ登録済み機種の場合は**必ず設定する**。アプリ内でニュースから該当機種の詳細スペック画面へ直接遷移できるようになる）
  ```json
  {
    "headline": "機種名：最新設定差・解析の見出し",
    "detail": "要点をまとめたリード文。",
    "catalogId": "example-machine",
    "paragraphs": [
      "仕様や抽選概要の補足段落。",
      "設定差が設けられている箇所や数値の差に関する段落。"
    ],
    "table": {
      "caption": "設定別の突破率・確率",
      "headers": ["設定", "トータル", "注目抽選"],
      "rows": [
        ["設定1", "61.2%", "14.1%"],
        ["設定2", "61.7%", "-"],
        ["設定6", "71.9%", "37.5%"]
      ]
    },
    "sourceUrl": "https://example.com/article",
    "sourceLabel": "元記事を見る（サイト名）"
  }
  ```

## 5. 定期更新（毎週日曜 9:00 JST）＆ニュースレター更新手順
1. 公式X・主要解析サイト（ちょんぼりすた、DMMぱちタウン、1GAME/一撃、ななプレス等）から以下を調査する：
   - 今週・来月の新台スロット導入情報（未登録機種の追加）
   - 今週・来月の新台パチンコ（P機・e機）導入情報および不足している定番人気スペックの追加
   - 直近3ヶ月以内または話題の既存スロット機種の最新解析（確定画面・設定差・特殊モード・突破率など）
2. `data/presets/*.json` を更新する（`quickSpec.updatedAt` に更新日 `YYYY-MM-DD` を記録）。ニュースや最新解析で実戦中にカウント可能な設定差が判明した機種については、上記セクション3に従い `counterDefs` にも該当カウンターを追加・更新する。
3. `data/news.json` の配列先頭に最新号ニュースレターを追加する（同日付の号が既にあれば更新、バックナンバーとして最大20号程度を維持。上記セクション4の基準を厳守し、重要トピック・設定差速報では詳細記事フォーマット（`paragraphs`・`table`・`sourceUrl`/`sourceLabel`）を活用する。アプリ側の変更報告や整備報告は一切書かない）。
4. `npm run urls:check`（新規追加・変更した URL の実ページ到達確認）および `npm run verify`（`lint`, `fitness:check`, `data:audit`, `test`, `build`, `budget:check`）を実行し、すべてパスすることを確認する。
5. すべてパスした場合のみ、`data/presets` と `data/news.json` の変更をコミットし（`public/presets/` は `.gitignore` 対象のためステージしない）、`git pull --rebase origin main` のうえで `git push origin main` して GitHub Pages へ自動デプロイする（`main` への直接 push が許可されない環境では作業ブランチに push して PR を作成する）。

## 6. 来店スケジュール（`data/visits.json`）の掲載基準＆定期更新（毎週金曜 9:00 JST）
- **対象媒体**：スロパチステーション来店（`slopachi`）、セブンズTV来店（`sevens`）
- **対象地域**：全国
- **情報源**：
  - スロパチステーション公式（`https://777.slopachi-station.com/` および各演者スケジュールページ）
  - セブンズTV公式（`https://sevens-tv.com/` / `https://sevens-tv.net/schedule.html`）
- **データ構造（`data/visits.json`）**：
  - `updatedAt`: 更新日（`YYYY-MM-DD`）
  - `items[]`:
    - `id`: 一意の英数字・ハイフンID（例：`slopachi-2026-12-23-isomaru-venice-moriguchi`）
    - `dateKey`: `YYYY-MM-DD`
    - `media`: `"slopachi"` または `"sevens"`
    - `performers`: 演者名の文字列配列（1名以上）
    - `hallName`: 正式店舗名（公式未公開の場合は空文字 `""`）
    - `prefecture`: 都道府県（例：`"東京都"`）
    - `area`: 市区町村（任意）
    - `note`: 補足メモ（任意）
- **品質ルール**：
  - ホームの「イベント日 → 特定日・取材・来店」タブから1タップでカレンダー登録／解除される前提で、正確性を重視する。
  - 未確認の日程・店舗名・演者名は絶対に捏造しない。
  - 店舗名が公式未公開の場合は `hallName: ""` とし、`prefecture` と `area` のみ記録する。
  - 前月以前ではなく、**開催日から直近90日（約3ヶ月）は保持**し、90日を超えた過去エントリのみ整理する（`npm run events:prune` 利用可）。
- **反映手順**：
  1. `data/visits.json` を更新する。
  2. セクション7の店舗イベント更新・`npm run halls:audit` とあわせて `npm run verify`（異常検知ゲート `data:audit` 込み）を実行し、全チェックがパスすることを確認する。
  3. すべてパスした場合のみ、`data/visits.json` 等をコミットし（`public/presets/` は `.gitignore` 対象のためステージしない）、`git pull --rebase origin main` のうえで `git push origin main` して自動デプロイする（`main` への直接 push が許可されない環境では作業ブランチに push して PR を作成する）。

## 7. 関東3都県店舗カタログ（`data/halls/*.json`）＆店舗イベント（`data/hall-events.json`）の保守基準（毎週金曜 9:00 JST）
- **対象エリア**：東京都（`tokyo.json`）・神奈川県（`kanagawa.json`）・埼玉県（`saitama.json`）の3都県に限定し、定期メンテナンスの肥大化を防ぐ。
- **データ構造**：
  - `data/halls/meta.json`：`version`, `updatedAt`, `files`
  - `data/halls/*.json`：`catalogId`, `name`, `aliases`, `prefecture`, `area`, `exchangeRateLabel`（判明分のみ）, `anniversaryDate`（`MM-DD`・判明分のみ）, `infoUrls: { pworld }`（P-WORLD 実在直URLが確認できた分のみ・推測禁止）, `verifiedAt`（`YYYY-MM-DD`）
    - ※「◯のつく日」等の特定日ルール（`specialDayHints`）はユーザー側で個別設定するため記載しない。
  - `data/hall-events.json`：`updatedAt`, `items[]`（`id`, `dateKey`, `prefecture`, `area`, `hallCatalogId`, `hallName`, `kind: 'coverage' | 'anniversary' | 'open'`, `title`, `media`, `note`, `sourceUrl`）
- **調査・収集方針（個別巡回禁止）**：
  - `data/halls/*.json` に掲載された店舗を1店舗ずつ巡回調査しない。
  - DMMぱちタウン（関東取材一覧）・みんパチ・でちゃう・P-WORLD等の「エリア・媒体一覧」から**当月分および公開済みの翌月分**の取材・周年・グランド/リニューアルオープンを一括抽出して `data/hall-events.json` を更新する（**開催日から直近90日（約3ヶ月）は保持**し、90日超えの過去エントリのみ整理する。`npm run events:prune` 利用可。未確認情報は捏造しない）。
- **店舗台帳の自動補完＆月次棚卸しルール**：
  - 毎週金曜の更新時、`data/visits.json` または `data/hall-events.json` に登場した関東3都県の未掲載店舗（グランドオープン等含む）が `npm run halls:audit` で検出された場合は、そのまま `data/halls/*.json` へ自動登録する。
  - **毎月第1金曜の月次棚卸し**：`npm run halls:sync`（確認）および `npm run halls:sync -- --apply`（反映）を用いて関東3都県のグランドオープン店舗の追加および閉店・休業候補の確認を行い、店舗台帳を最新状態に保つ（`meta.json` の `updatedAt` も更新）。
- **監査＆反映手順**：
  1. `npm run halls:audit` を実行し、都道府県別の店舗数、重複、必須項目欠落、90日以上未更新店舗、`data/visits.json`・`data/hall-events.json` 内の関東未掲載店舗を確認する。
  2. 新規追加・変更した URL がある場合は `npm run urls:check` を実行し、`npm run verify`（異常検知ゲート `data:audit` 込み）パス後、`public/presets/` を含めずにコミット＆プッシュする。
