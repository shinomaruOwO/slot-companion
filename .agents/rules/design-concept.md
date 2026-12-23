# スロログ（slot-companion）デザインコンセプト・意図的仕様ルール

このルールは、今後の新画面追加・UI修正・リファクタリング時に、**過去の意図的な設計コンセプトや iPhone 向け配慮が誤って破壊・巻き戻しされないようにする**ための不変ルールである。

---

## 1. ターゲット端末・操作前提
- **主対象端末**: iPhone（論理幅 **390px**・片手親指操作・PWA standalone モード）を基準に設計する。PC画面（`lg:` 以上）は広い余白とサイドナビで拡張対応する。
- **iOS Safari 自動ズーム防止（変更厳禁）**:
  - `src/styles/index.css` の `@media (pointer: coarse)` における `input / select / textarea { font-size: 16px; }` ルールは**絶対に削除・弱体化しない**（16px 未満にすると iPhone で入力欄タップ時に画面が強制拡大されるため）。
- **セーフエリア**:
  - モバイル全画面オーバーレイ（`fixed inset-0 z-[45]`）には必ず `<div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />` を先頭に配置し、ステータスバーとの重なりを防ぐ。

---

## 2. UI・ボタン・共通コンポーネント原則（`ui-controls.md` 連携）
- **ボタンサイズ**: `.agents/rules/ui-controls.md` に従い、主要アクションは `h-10+`（`rounded-[8px]`〜`[10px]`）、切替・タブ・プルダウンは `h-9`〜`h-10`、省スペースアイコンには必ず `hit-44` を付与する。`h-7`・`h-6`・小さな丸ピル操作チップは作らない。
- **共通コンポーネントの優先利用**:
  - シェアモーダル: `ShareCardModal`（`src/components/ShareCardModal.tsx`）
  - ランキングメダル: `RankMedallion`（`src/components/RankMedallion.tsx`）
  - 外部解析リンク: `MachineExternalLinks`（`src/components/MachineExternalLinks.tsx`）
  - ON/OFF トグル: `ToggleSwitch`（`src/components/ToggleSwitch.tsx`）
  - プルダウン: `CompactSelect`（`src/components/CompactSelect.tsx`）
  - サブ画面ヘッダー: `SubPageHeader`（`src/components/SubPageHeader.tsx`）
- **Escape キー排他**: 独自モーダルを追加する場合は必ず `src/components/overlayStack.ts`（`pushOverlay` / `removeOverlay` / `isTopOverlay`）に参加させ、下層の `BottomSheet` と同時に閉じないようにする。

---

## 3. 画面遷移・コンテナ使い分けルール
- **メインタブ（4画面）**: `App.tsx` の `NavRoute`（`home` / `analytics` / `halls` / `settings`）で管理。タブ切替時は他タブのハッシュ残留をクリアする。
- **SubPage（情報量が多い閲覧・編集・一覧画面）**:
  - `useHashSubRoute` で URL ハッシュと連動させ、スマホのスワイプ戻り／ブラウザ戻るで閉じられるようにする。
  - 更新履歴は `ChangelogSubPage`、店舗攻略ノートは `HallGuideSubPage` として SubPage に統一する。
- **BottomSheet（軽量な入力・選択・確認シート）**:
  - **二重 BottomSheet 禁止**: `BottomSheet` の上から別の `BottomSheet` を重ねて開かない（編集等へ移る場合は親を閉じるか SubPage から開く）。

---

## 4. 意図的なデフォルト仕様（勝手に変更・巻き戻し禁止）
以下の挙動はユーザーの明確な設計意図に基づくため、バグと誤認して変更しないこと：
1. **機種一覧（カタログ）のお気に入り初期非表示**:
   - `MachineCatalogSubPage.tsx` の `showFavorites` 初期値 `false` は意図的（「まだお気に入りに登録していない台から探す」用途）。
   - カタログ画面からのお気に入り解除禁止（誤操作防止）も維持する。
2. **手動登録・実戦編集のシンプル設計**:
   - `ManualSessionSheet.tsx` / `SessionEditScreen.tsx` には画面の煩雑化を防ぐため「貯メダル投資/預入」「開始・終了時刻」の入力欄を増やさない。
   - 実戦削除時に店舗の `storedMedals` を自動巻き戻ししない。
   - 店舗未設定時のデフォルトレート（50枚/1,000円）・丸め単位（500円）を維持する。
3. **初回・0件時の自動フォールバック**:
   - `StartSessionSheet.tsx`: お気に入りが0件のときだけ自動で「全機種」タブ（`'catalog'`）を開く。
   - `HomeEventsView.tsx`: 登録済み予定が0件のときだけ自動で「特定日・来店」タブ（`'candidates'`）を開く。
4. **マイリスト機種タップ時の表示順**:
   - 既存機種を開いたときは「台詳細・解析」（`'detail'`）を初期表示し、スワイプまたはタブで「カウンター・メモ」編集へ切り替える。
5. **分析画面のリセット方針**:
   - `AnalyticsScreen.tsx` の初期期間・集計基準・グラフ種別（`year` / `settled` / `slump`）はリロード時リセットを維持する。
6. **クラウド同期ON時のバックアップリマインド**:
   - GitHub クラウド同期が有効（`enabled === true`）のときは、ホームに手動JSONバックアップのリマインドバナーを出さない。

---

## 5. アーキテクチャ・データ層ルール
- **依存方向**: `features/` → `db/` → `domain/` の一方向を守る（`db/` から `features/` を import しない）。
- **永続化ユーティリティ**: `localStorage` は `src/db/storage.ts`、静的 JSON 取得は `src/db/fetchStaticJson.ts` を通す。
- **品質ゲート**: 変更後は必ず `npm run verify`（`lint && fitness:check && test && build && budget:check`）を実行し、循環依存0件・`Ce <= 20`・全テストPASSを確認する。
