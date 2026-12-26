# スロログ v6 ゼロベース再設計・設計書 & 仕様トレーサビリティ台帳

本書は、スロログ（`slot-companion` v5.0.0）の全仕様を1項目も漏らさずに継承しつつ、肥大化・散逸した構造をゼロベースで再設計・段階移行するための設計書（Blueprint）兼仕様トレーサビリティ台帳です。

---

## 1. ロールバック保証と安全ネット

現行安定版（v5.0.0）を一切破壊せず、いつでも即座に元の状態へ戻せるよう以下を固定しています。

- **ベースラインタグ**: `v5.0.0-baseline`（`main` ブランチの v5.0.0 時点に付与）
- **作業ブランチ**: `v6-redesign`（すべての再設計作業はこのブランチでのみ実施し、`main` は変更しない）
- **即時ロールバック手順**:
  - 開発中に現行版へ戻す場合: `git checkout main`
  - タグ時点へ完全復元する場合: `git checkout -b recover-v5 v5.0.0-baseline`
- **データ・運用互換性**:
  - 週次 Cloud Automations（日曜: 機種カタログ・ニュース / 金曜: 店舗・イベント・来店）が更新する `data/*.json` のスキーマは変更しない。
  - IndexedDB（`SlotCompanionDB`）および GitHub Private Repo 同期（`slot-companion-data.json` schemaVersion 6 + `media/YYYY-MM/`）との完全後方互換を維持する。

---

## 2. 現行仕様トレーサビリティ台帳（Spec Ledger）

[APP_SPECIFICATION.md](./APP_SPECIFICATION.md) と [design-concept.md](../.agents/rules/design-concept.md) の全仕様を ID 化し、テスト・実装と 1:1 で紐づけます。

### 2-1. 機能領域（7領域）

| Spec ID | 領域 | 主な仕様・責務 | 検証テスト（既存19本＋追加） |
|---|---|---|---|
| **SPEC-NAV** | ナビゲーション＆シェル | 4メインタブ（`home` / `analytics` / `halls` / `settings`）＋中央「実戦」ボタン、タブ再タップ時のリセット、3共通オーバーレイ（`news` / `album` / `changelog`）、5段階優先度お知らせバナー、二重 `BottomSheet` 禁止、`overlayStack` による `Escape` 排他制御 | `tests/router.test.ts` |
| **SPEC-SES** | 実戦ライフサイクル | 開始（お気に入り0件フォールバック）→ 実戦中（3タブ横スワイプ・最小化・現金/貯メダル投資キーパッド＆Undo・単純/率カウンター＆合算・解析表示・当たり履歴・設定タグ・写真最大6枚）→ 精算終了（次の台へ持ちメダル移動・ノリ打ち精算直行）→ 手動登録・過去編集・削除 | `calculations.test.ts`, `counterHelpers.test.ts`, `sessionEditHelpers.test.ts`, `mediaAssets.test.ts` |
| **SPEC-GRP** | ノリ打ち精算 | 日単位1件（`DayGroupSettlement`）・3精算方式（`detailed` / `rough_total` / `rough_mine`）、精算前（`rawProfit`）／精算後（`finalProfit`）の分離 | `calculations.test.ts`, `analytics.test.ts` |
| **SPEC-CAL** | カレンダー＆イベント日 | 月間サマリー、年月ピッカー（収支月マーク）、日別詳細、特定日4ルール（`digit` / `zorome` / `weekday` / `month_day`）＋単発予定＋店舗イベント＋来店スケジュール、絞り込み＆ワンタップ登録、0件時フォールバック | `hallEvents.test.ts`, `visitSchedule.test.ts` |
| **SPEC-ANL** | データ分析 | 4期間スコープ（`month` / `year` / `custom` / `all`）× 精算前後 × プレイスタイル × 内訳専用媒体切替、2種グラフ（累計推移比較オーバーレイ／棒グラフ＋累計線）、7内訳ビュー、ドリルダウン、過去実戦検索、収支シェアカード（スクショモード） | `analytics.test.ts`, `profitShare.test.ts` |
| **SPEC-MYL** | マイページ＆カタログ | マイ設定（活動エリア・ニックネーム）、店舗（換金率・貯メダル・特定日・店舗別カレンダー・1,148店カタログ・未紐づけ整理・D&D並替）、機種（9カテゴリ・202機種カタログ・ワンタップ同期＆上書き確認・未紐づけ整理）、メンバー、マイ機種ランキングTOP5（年代別・シェアカード） | `hallCatalog.test.ts`, `presetCatalog.test.ts`, `catalogSearch.test.ts`, `rankingShare.test.ts`, `unlinkedMachines.test.ts` |
| **SPEC-SET** | 設定＆クラウド同期 | 3テーマ（`system` / `dark` / `light`）、GitHub双方向同期（写真遅延取得・一括DL・キャッシュ解放・Tombstone削除同期・トークン期限警告）、JSON/CSVバックアップ＆リマインド、永続ストレージ・診断ログ、PWA更新、パッチノート | `backup.test.ts`, `syncMerge.test.ts`, `mediaSync.test.ts`, `normalize.test.ts`, `dbUtils.test.ts`, `diagnosticsAndSecurity.test.ts` |

### 2-2. 意図的な標準仕様（不変ポリシー：`src/domain/policies.ts`）

| Policy ID | 仕様内容 | 参照元定数 |
|---|---|---|
| **POL-01** | 機種一覧（カタログ）はお気に入り初期非表示（`false`）かつカタログ側からの解除禁止 | `CATALOG_POLICY` |
| **POL-02** | 実戦開始シートはお気に入り1件以上→「お気に入り」、0件→「全機種」 | `INITIAL_TAB_POLICY` |
| **POL-03** | イベント日画面は登録済み予定1件以上→「登録済み」、0件→「特定日・来店」 | `INITIAL_TAB_POLICY` |
| **POL-04** | マイページ既存機種タップ時は「台詳細・解析」（`'detail'`）を初期表示 | `INITIAL_TAB_POLICY` |
| **POL-05** | 手動登録・実戦編集に貯メダル欄・開始/終了時刻欄を設けない（貸出/交換50枚・丸め500円） | `SESSION_FORM_POLICY` |
| **POL-06** | 実戦削除時に店舗の貯メダル残高を自動巻き戻ししない | `SESSION_FORM_POLICY` |
| **POL-07** | 分析画面の初期状態（`year` / `settled` / `slump`）はリロード時にリセット | `ANALYTICS_INITIAL_POLICY` |
| **POL-08** | GitHubクラウド同期 ON 時はホームの手動 JSON バックアップリマインドを非表示 | `AppNoticeBanner` / `cloudSyncState` |
| **POL-09** | iPhone 390px片手操作基準、`input/select/textarea` 16px保証、`h-10+` / `h-9` / `hit-44` | `UI_TOUCH_POLICY` |

---

## 3. v6 4層アーキテクチャ定義

依存方向は常に一方向（上位 → 下位）とし、`scripts/check-fitness.mjs` により **循環依存 0件・`Ce <= 20`・`any` 0件・XSS危険API 0件** を機械的に強制します。

```text
src/
  domain/     # 第1層：純粋ロジック・ポリシー定数・計算・集計・精算・マージ（外部依存ゼロ）
  schema/     # 第2層：ランタイム検証・型・レガシー互換変換の隔離（legacy/ と validators）
  db/         # 第3層：IndexedDB (v8) 永続化・トランザクション同期・静的カタログ取得
  app/        # 第4層：単一宣言的ハッシュルーター (router.ts) と薄いApp Shell
  components/ # 共通UIプリミティブ（BottomSheet, SubPageHeader, CompactSelect, ShareCardModal 等）
  features/   # 各機能画面（1ファイル300行以内を目安に責務分割）
```

### 主要な設計改善ポイント
1. **意図的仕様ポリシーの定数化（`src/domain/policies.ts`）**：暗黙のマジックナンバーや各画面に散っていたデフォルト値を単一の純粋モジュールに集約。
2. **単一・型安全な宣言的ハッシュルーター（`src/app/router.ts`）**：`resolveInitialRouteFromHash` やタブ切替時のハッシュクリア、サブページ・オーバーレイハッシュ構築を純粋関数として統一。
3. **スキーマ検証＆レガシー変換の隔離（`src/schema/`）**：旧カテゴリ（`smart-slot`, `normal`）や旧交換率（`5.6`, `custom`）、各種入力プリミティブ検証を専用層へ分離。
4. **IndexedDB v8 統合メタストア（`src/db/database.ts`, `src/db/appMeta.ts`）**：`localStorage` 散在（20キー）を段階的に IndexedDB `appMeta` テーブルへ統合できる基盤を用意（v1〜v7 完全互換）。

---

## 4. 段階移行ロードマップ（Phase 0〜5）

| Phase | 内容 | 主な成果物 | ステータス |
|---|---|---|---|
| **Phase 0** | ロールバック安全ネット構築 | `v5.0.0-baseline` タグ、`v6-redesign` ブランチ | **完了** |
| **Phase 1** | 仕様トレーサビリティ台帳＆v6詳細設計書 | `docs/V6_REDESIGN_BLUEPRINT.md` | **完了** |
| **Phase 2** | v6 コア基盤構築 | `src/domain/policies.ts`, `src/app/router.ts`, `src/schema/{legacy,validators}.ts`, `SlotCompanionDB` v8 + `src/db/appMeta.ts`, `tests/router.test.ts` | **完了** |
| **Phase 3** | 実戦ドメイン統一（`SessionDraft` 状態機械）＆フォーム統合 | `src/domain/sessionDraft.ts`, `MedalRateConverterPanel.tsx`, `QuickHallCreateForm.tsx`, `tests/sessionDraft.test.ts` | **完了** |
| **Phase 4** | 巨大画面の分割再設計（上位3画面の解体） | `MachineCatalogCard.tsx`, `MachineCatalogFilters.tsx`, `homeEventsAggregation.ts`, `AnalyticsBreakdownToolbar.tsx`, `tests/homeEventsAggregation.test.ts` | **完了** |
| **Phase 5** | Canvas シェアカード共通エンジン化＆最終E2E・既存データ互換検証 | `shareCanvasPrimitives.ts`, `tests/shareCanvasPrimitives.test.ts`, `npm run verify` + `test:e2e` 全通過 | **完了** |
