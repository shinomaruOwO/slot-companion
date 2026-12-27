# スロログ（slot-companion）デザイン・意図的仕様ルール

本ルールはエージェント向けの**不変ガードレール一覧**。詳細なサイズ表・共通コンポーネント一覧・画面設計・レイヤー構成は [docs/DESIGN_CONCEPT.md](../../docs/DESIGN_CONCEPT.md)、UX品質・画面遷移・再タップ・ジェスチャーの受け入れ基準は [docs/UX_REQUIREMENTS.md](../../docs/UX_REQUIREMENTS.md) を正とする。

## 変更禁止・必須チェック
- **基準端末・iOS 配慮**: iPhone 論理幅 **390px** 片手操作を基準（`lg:` 以上は拡張対応）。`src/styles/index.css` の `@media (pointer: coarse)` における `input / select / textarea { font-size: 16px; }` は削除・弱体化厳禁。モバイル全画面オーバーレイ（`fixed inset-0 z-[45]`）先頭に `<div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />` を配置する。
- **UI コントロール最小基準**: 主要アクション `h-10+`、タブ・切替・プルダウン `h-9`〜`h-10`、省スペースアイコンには `hit-44`。`h-7`/`h-6`・小さな丸ピル操作チップ並列・390px 横スクロール頼みフィルタは禁止。複数フィルタは均等グリッド / `CompactSelect` / 折りたたみ「絞り込み」パネルで整理する。
- **共通コンポーネント優先・排他制御**: シェアモーダルは `ShareCardModal`、メダルは `RankMedallion`、外部リンクは `MachineExternalLinks`、トグルは `ToggleSwitch`、プルダウンは `CompactSelect`、ヘッダーは `SubPageHeader` を優先利用。独自モーダルは `src/components/overlayStack.ts` に参加させて `Escape` 閉じを排他制御する。
- **画面遷移**: メインナビ 4 タブ（`home` / `analytics` / `info` / `halls`、およびマイページ右上・サイドナビからの `settings`）は切替時に他タブのハッシュ残留をクリア。情報量の多い画面は SubPage（`useHashSubRoute` 連動、`ChangelogSubPage` / `HallGuideSubPage` 含む）。`BottomSheet` は軽量用途のみとし、**二重 `BottomSheet` 禁止**。

## 意図的なデフォルト仕様（変更・巻き戻し禁止）
1. **機種一覧（カタログ）**: `MachineCatalogSubPage.tsx` の `showFavorites` 初期値 `false` とカタログ側からの解除禁止を維持。
2. **手動登録・実戦編集**: `ManualSessionSheet.tsx` / `SessionEditScreen.tsx` に貯メダル欄・開始/終了時刻欄を増やさない。実戦削除時に店舗の `storedMedals` を自動巻き戻ししない。店舗未設定時のデフォルトレート（50枚/1,000円）・丸め単位（500円）を維持。
3. **初回・0件時フォールバック**: `StartSessionSheet.tsx` はお気に入り 0 件時のみ `'catalog'`、`HomeEventsView.tsx` は登録済み予定 0 件時のみ `'candidates'` を開く。
4. **マイリスト機種タップ順**: 既存機種は「台詳細・解析」（`'detail'`）を初期表示し、スワイプまたはタブで編集へ切替。
5. **分析画面リセット**: `AnalyticsScreen.tsx` の初期状態（`year` / `settled` / `slump`）はリロード時リセットを維持。
6. **バックアップリマインド**: GitHub クラウド同期 ON（`enabled === true`）時はホームに手動 JSON リマインドを出さない。

## アーキテクチャ・品質ゲート
- 依存方向は `features/` → `db/` → `domain/` の一方向（逆依存禁止）。`localStorage` は `src/db/storage.ts`、静的 JSON 取得は `src/db/fetchStaticJson.ts` を経由する。
- 変更後は必ず `npm run verify`（`lint && fitness:check && test && build && budget:check`）で循環依存 0・`Ce <= 20`・全テスト PASS を確認する。
- UI・操作性に関わる変更後は `npm run test:e2e`（Playwright 390px 実ブラウザ検証）も実行する。データ上限・保存形式の変更時は `normalize.ts` / `backup.ts` / `syncMerge.ts` を横断点検し、対応する単体テストを追加する。
