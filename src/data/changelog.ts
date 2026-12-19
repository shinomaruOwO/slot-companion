import { STORAGE_KEYS } from '../db/storageKeys';

export type ChangeCategory = 'new' | 'improve' | 'fix';

export interface ChangelogItem {
  category: ChangeCategory;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: ChangelogItem[];
}

/**
 * アプリの更新履歴（新しいバージョンを先頭に追加）
 * バージョン番号は package.json の version と揃える（vX.Y.Z）。
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v3.0.0',
    date: '2026.12.19',
    title: '機種一覧＆スペック絞り込み・実戦中「解析・台詳細」タブ・直リンク対応の大型アップデート',
    items: [
      {
        category: 'new',
        text: '全152機種にちょんぼりすた・DMMぱちタウンの個別記事直リンクURLと簡易スペック（コイン単価・初当たり確率・機械割/ボーダー・天井/やめどき・主な小役確率）を収録しました。自動新台更新にも同様のデータ付与を組み込んでいます',
      },
      {
        category: 'new',
        text: '実戦中画面を「実戦・カウント」「解析・台詳細」「履歴・メモ」の3タブ構成へ刷新し、実戦中でも大きな解析ボタンや簡易スペックをすぐ確認できるようになりました。設定画面から「Chromeで直接開く」モードへの切替にも対応しています',
      },
      {
        category: 'new',
        text: '機種一覧（旧：共有カタログ）にコイン単価・初当たり確率の絞り込み、並び替え（新台順・単価順・初当たり順・設定6機械割順）、およびクエリ検索（例：単価>=3.8、初当り<=250、割>=114）を追加しました',
      },
      {
        category: 'improve',
        text: 'マイリストの機種タブを「★お気に入り機種（＋独自作成機種）」中心のシンプルな構成へ刷新しました（既存で取り込み済みの機種は自動的に★お気に入りへ移行されます）。実戦開始シートも「★お気に入り（プルダウン選択）」と「全機種から探す（お気に入り未登録でも小役カウンター付きでそのまま開始）」の2タブ構成に刷新しました',
      },
      {
        category: 'fix',
        text: 'スマホ表示時にプルダウン（全年代・メーカー・ダイアログ内選択など）の閉じた状態の文字が大きすぎて見切れる不具合を修正しました。実戦中ヘッダーの文字被りも解消しています',
      },
    ],
  },
  {
    version: 'v2.4.0',
    date: '2026.12.19',
    title: '設定画面から切り替えられる「試作（洗練）」UIデザインを追加',
    items: [
      {
        category: 'new',
        text: '設定タブの「UIデザイン」から、現行デザインを残したまま「試作」デザインへいつでも切り替えられるようになりました',
      },
      {
        category: 'improve',
        text: '試作デザインでは現行の色合いを維持しつつ、カード・ボタン・セグメント切替の立体感や質感、キーパッド押下時の視覚フィードバック、お気に入り・設定確定タグの落ち着いた表示を最適化しています',
      },
      {
        category: 'improve',
        text: '試作デザイン時、データ分析の日別・月別・機種別・店舗別・曜日別・ランキング・投資額帯別・ノリ打ち相性のすべてに背景透過データバーを反映しました',
      },
    ],
  },
  {
    version: 'v2.3.0',
    date: '2026.12.15',
    title: 'お気に入り台（金色枠）・フィルター・実戦開始クイック選択・分析連動',
    items: [
      {
        category: 'new',
        text: 'マイリストおよび共有カタログで機種を★お気に入り登録できるようになりました。お気に入り台のカードは金色枠と光彩でハイライトされ、一覧の先頭に優先表示されます',
      },
      {
        category: 'new',
        text: 'マイリスト・共有カタログ・分析画面（機種別内訳）に「★お気に入り」絞り込みフィルターを追加し、お気に入り台だけの合計収支・勝率もひと目で確認できるようになりました',
      },
      {
        category: 'new',
        text: '実戦開始シートに金色枠の「★お気に入り」1タップ選択チップと最優先グループを追加し、実戦履歴やマイランキングにもお気に入り台の★マークを反映しました',
      },
    ],
  },
  {
    version: 'v2.2.0',
    date: '2026.12.15',
    title: 'マイランキング＆収支レポートのシェア・画像保存・スクショ撮影モード',
    items: [
      {
        category: 'new',
        text: 'マイリストの「マイランキング（TOP5）」にシェア機能を追加しました。高解像度カード画像の共有・PNG保存・画像コピー・テキストコピーに対応しています',
      },
      {
        category: 'new',
        text: '分析画面の収支（月別・期間指定・年別・全期間）を1枚のレポート画像として共有・保存できるようになりました（推移グラフ・投資/回収・機種別TOP3の表示ON/OFFに対応）',
      },
      {
        category: 'new',
        text: 'シェアモーダルに操作UIをすべて隠す全画面「スクショ用」モードと、ダーク／ライト配色切替を追加しました',
      },
    ],
  },
  {
    version: 'v2.1.0',
    date: '2026.12.15',
    title: '共通カタログの新台自動更新・新台追加のお知らせ機能',
    items: [
      {
        category: 'new',
        text: '共通カタログに新しい機種が追加されたとき、画面上部に「新台追加のお知らせ」バナーを表示し、追加機種の一覧を確認できるようになりました',
      },
      {
        category: 'improve',
        text: '共通カタログの新台データが毎週自動で最新化されるようになりました',
      },
    ],
  },
  {
    version: 'v2.0.0',
    date: '2026.12.13',
    title: 'メジャーアップデート：UI全面刷新・マイランキング・台情報リンク・共有カタログ強化',
    items: [
      {
        category: 'new',
        text: 'マイリストに年代別「マイランキング（TOP5）」機能を追加しました（GitHubクラウド同期・年代プルダウン切替に対応）',
      },
      {
        category: 'new',
        text: '実戦中画面・共有カタログ・機種編集画面・実戦詳細から、ワンタップで解析サイト（ちょんぼりすた／Google検索）の台情報を開けるようになりました',
      },
      {
        category: 'new',
        text: '共有カタログの最新内容をマイリストの登録済み機種へ反映できる機能を追加しました（更新あり時のみスリム通知表示、手動同期は共有カタログ画面のヘッダーから実行可能）',
      },
      {
        category: 'new',
        text: '小役カウンターに1タップ「戻す（Undo）」「+50G」「-100G」ボタンと、4種の新アイコン（BAR・REG／CZ／画面・示唆／ハズレ・特殊）を追加しました',
      },
      {
        category: 'new',
        text: '設定画面に折りたたみ式の「更新履歴（パッチノート）」、新バージョン通知バナー、クイック「更新」ボタン、および実戦データのCSV書き出し機能を追加しました',
      },
      {
        category: 'improve',
        text: 'マイリスト・設定・実戦編集画面をサブ画面構成（戻る・スワイプ戻り対応）へ刷新し、実戦中画面を「実戦（投資＋小役）」と「記録（当たり履歴・設定・メモ）」の2タブに統合しました',
      },
      {
        category: 'improve',
        text: 'マイリスト（店舗・機種・メンバー）を角丸カード表示に統一し、共有機種カタログも2段カード＋詳細シート・年代プルダウン絞り込みへ見直しました',
      },
      {
        category: 'improve',
        text: '実戦中の挙動メモ自動保存、画面常時点灯（WakeLock）設定の記憶、カテゴリ別の当たり履歴サジェスト、プリセット全機種の小役アイコン見直し（ジャグラーREG合算標準化）を行いました',
      },
      {
        category: 'improve',
        text: 'GitHubクラウド同期に連携解除ボタンを追加し、ライトモードの視認性・月ピッカー凡例・ホーム上部ボタン・検索クリアなど各所の使い勝手を改善しました',
      },
      {
        category: 'fix',
        text: '共有カタログの機種名・メーカー・スペック区分・導入月を公式／P-WORLD基準の正式表記へ統一・修正しました',
      },
      {
        category: 'fix',
        text: 'クラウド同期中の入力上書きや起動時の不要な全件書き換え、タブ切替時の表示月リセット・URLハッシュ残留、分析画面の店舗数値不一致などの不具合を修正しました',
      },
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026.12.11',
    title: '正式版リリース・機種プリセットカタログとPC大画面対応',
    items: [
      {
        category: 'new',
        text: 'スマスロ（AT / A+ART / BT）・ジャグラー・メダル機・パチンコの内蔵機種プリセットカタログを導入・拡充しました',
      },
      {
        category: 'new',
        text: 'PCやタブレットなど横幅の広い画面向けにサイドナビゲーションを追加しました',
      },
      {
        category: 'improve',
        text: 'スランプグラフ・日別／月別棒グラフ・ランキングパネルのレイアウトと視認性を改善しました',
      },
    ],
  },
  {
    version: 'v0.9.0',
    date: '2026.12.09',
    title: '「スロログ」名称変更・ライトモード・PWA更新機能',
    items: [
      {
        category: 'new',
        text: 'アプリ名を「スロログ」に変更し、外観テーマ（端末に合わせる／ダーク／ライト）を追加しました',
      },
      {
        category: 'new',
        text: 'PWAの自動更新通知バナー・最新版更新ボタン・iPhone向け上部余白調整を追加しました',
      },
      {
        category: 'new',
        text: '確定／推定設定タグ・メンバー管理・ノリ打ち相性／傾向分析・iPhoneハプティクスに対応しました',
      },
    ],
  },
  {
    version: 'v0.7.0',
    date: '2026.12.08',
    title: 'GitHubクラウド同期・ノリ打ち精算に対応',
    items: [
      {
        category: 'new',
        text: 'GitHubリポジトリを使った複数端末間の自動双方向クラウド同期に対応しました',
      },
      {
        category: 'new',
        text: '日別のノリ打ち精算機能と、データ分析の個人実収支・期間指定を追加しました',
      },
    ],
  },
];

export const LATEST_CHANGELOG: ChangelogEntry = CHANGELOG[0] ?? {
  version: 'v1.0.0',
  date: '2026-01-01',
  title: '初期リリース',
  items: [],
};

/**
 * 最後に確認したパッチノートのバージョンを取得
 */
export function getLastSeenChangelogVersion(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION);
  } catch {
    return null;
  }
}

/**
 * 指定バージョン（省略時は最新）のパッチノートを既読として記録
 */
export function markChangelogSeen(version: string = LATEST_CHANGELOG.version): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION, version);
  } catch {
    // ストレージ無効時は無視
  }
}

/**
 * 最新バージョンのパッチノートが未読かどうかを判定
 */
export function hasUnreadChangelog(): boolean {
  return getLastSeenChangelogVersion() !== LATEST_CHANGELOG.version;
}
