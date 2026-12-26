/**
 * スロログ（slot-companion）の意図的な標準仕様・不変ポリシー定数
 *
 * `.agents/rules/design-concept.md` および `docs/DESIGN_CONCEPT.md` に定義された
 * 仕様をコード上の単一ソースとして管理する（外部依存ゼロ）。
 */

/** 機種一覧（カタログ）の誤操作防止ポリシー */
export const CATALOG_POLICY = {
  /** 機種カタログの初期表示ではお気に入り登録済み機種を非表示にする */
  initialShowFavorites: false,
  /** カタログ画面からお気に入り解除を行わせない（誤タップ防止） */
  allowUnfavoriteFromCatalog: false,
} as const;

/** 実戦フォーム・精算・削除時のシンプル化ポリシー */
export const SESSION_FORM_POLICY = {
  /** 手動登録・実戦編集に貯メダル欄を設けない */
  includeStoredMedalsInManualAndEdit: false,
  /** 手動登録・実戦編集に開始/終了時刻欄を設けない */
  includeStartEndTimeInManualAndEdit: false,
  /** 実戦削除時に店舗の貯メダル残高を自動巻き戻ししない */
  rollbackStoredMedalsOnDelete: false,
  /** 店舗未設定時のデフォルト貸出枚数（1,000円あたり） */
  defaultLoanMedalsPer1000Yen: 50,
  /** 店舗未設定時のデフォルト交換枚数（1,000円あたり） */
  defaultExchangeMedalsPer1000Yen: 50,
  /** 換金額換算の丸め単位（円） */
  defaultRoundingUnitYen: 500,
} as const;

/** 画面・シートの初期タブ自動選択ポリシー */
export const INITIAL_TAB_POLICY = {
  /** 稼働開始シート：お気に入り1件以上 */
  startSessionWithFavorites: 'favorites',
  /** 稼働開始シート：お気に入り0件時フォールバック */
  startSessionWhenFavoritesEmpty: 'catalog',
  /** イベント日画面：登録済み予定1件以上 */
  homeEventsWithRegistered: 'registered',
  /** イベント日画面：登録済み予定0件時フォールバック */
  homeEventsWhenRegisteredEmpty: 'candidates',
  /** マイリスト既存機種タップ時の初期タブ */
  myListExistingMachineInitialTab: 'detail',
} as const;

/** 分析画面の初期状態ポリシー（リロード時リセット） */
export const ANALYTICS_INITIAL_POLICY = {
  scope: 'year',
  profitMode: 'settled',
  chartMode: 'slump',
  resetOnReload: true,
} as const;

/** 画面上部お知らせバナーの表示優先順位（上位優先） */
export const NOTICE_BANNER_PRIORITY = [
  'app_update',
  'whats_new',
  'newsletter',
  'catalog_announcement',
  'backup_reminder',
] as const;

/** iPhone 片手操作基準・タッチ領域ポリシー */
export const UI_TOUCH_POLICY = {
  baseLogicalWidthPx: 390,
  minPrimaryActionHeightPx: 40,
  minControlHeightPx: 36,
  minTouchTargetPx: 44,
  preventIosZoomFontSizePx: 16,
} as const;
