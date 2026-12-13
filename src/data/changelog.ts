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
    version: 'v1.5.2',
    date: '2026.12.13',
    title: 'マイリスト・共有カタログの1行コンパクト表示とフィルタUI改善',
    items: [
      {
        category: 'improve',
        text: 'マイリスト「機種」タブの共有カタログ反映ボタンを、更新がある時だけ1行のスリム表示に変更しました（手動での最新同期は共有機種カタログ画面のヘッダーからいつでも実行できます）',
      },
      {
        category: 'improve',
        text: 'マイリスト「機種」タブと共有機種カタログの一覧を1行表示（長い機種名は「…」省略）に変更し、スマホ画面で多くの機種を見渡せるようにしました',
      },
      {
        category: 'new',
        text: '共有機種カタログの各行に「詳細」ボタンを追加し、正式名称・小役カウンター項目・解析メモ・解析サイトリンクを詳細シートで確認できるようにしました',
      },
      {
        category: 'improve',
        text: '共有機種カタログの「年代・新台」フィルタとマイランキング（TOP5）の「年代」切替をプルダウン形式に変更し、横スクロールなしで選べるようにしました',
      },
    ],
  },
  {
    version: 'v1.5.1',
    date: '2026.12.13',
    title: '共通カタログのワンボタン反映・設定トップからのアプリ更新・パッチノート折りたたみ表示',
    items: [
      {
        category: 'new',
        text: 'マイリスト「機種」タブに共通カタログの最新内容を反映できるワンボタンを追加しました。未編集の機種はそのまま自動反映し、自分で編集済みの機種は上書き確認シートで選んで反映できます',
      },
      {
        category: 'new',
        text: '設定トップ画面の「表示・アプリ更新」行にクイック「更新」ボタンを追加し、サブ画面を開かずにワンタップで最新版へ更新できるようにしました',
      },
      {
        category: 'improve',
        text: '更新履歴（パッチノート）をバージョンごとの折りたたみ表示に変更し、一覧を見やすく整理しました',
      },
    ],
  },
  {
    version: 'v1.5.0',
    date: '2026.12.13',
    title: '小役アイコン拡充・実戦UX改善・データ同期と画面遷移の全面見直し',
    items: [
      {
        category: 'new',
        text: 'スロット用の小役・判別アイコンに「BAR・REG」「CZ」「画面・示唆」「ハズレ・特殊」の4種を追加し、実戦詳細・編集画面にもアイコンを表示するようにしました',
      },
      {
        category: 'new',
        text: '小役カウンターに1タップ「戻す（Undo）」ボタンと「+50G」「-100G」ボタンを追加し、−1モードは1回減算後に自動で＋1へ戻るようにしました',
      },
      {
        category: 'improve',
        text: '台情報リンク先の選択肢を「ちょんぼりすた」「Google検索」に見直しました（Google検索では機種名＋解析で検索します）',
      },
      {
        category: 'improve',
        text: 'プリセット全機種の小役アイコンと強レア役バッジを見直し、ジャグラー系には「REG合算（単独＋チェリー重複）」を標準設定しました',
      },
      {
        category: 'improve',
        text: '実戦中の挙動・示唆メモを自動保存に対応し、画面常時点灯（WakeLock）設定の記憶、カテゴリー別の当たり履歴サジェスト、投資キーパッドの+10k視認性向上を行いました',
      },
      {
        category: 'improve',
        text: 'GitHubクラウド同期に連携解除（トークン削除）ボタンを追加し、ライトモードの視認性・月ピッカー凡例・ホーム上部ボタンの押しやすさ・検索クリア機能・ランキング削除の2段階確認を改善しました',
      },
      {
        category: 'fix',
        text: 'クラウド同期中の入力上書きや起動時の不要な全件書き換え、トゥームストーン上限カット、完了済み実戦のカウンター自動同期漏れなどデータ管理周りの不具合を修正しました',
      },
      {
        category: 'fix',
        text: 'タブ切替時のホーム表示月リセット・URLハッシュ残留、分析画面の店舗ランキングと詳細の数値不一致、共有カタログで登録済み機種の「編集して追加」が保存できない不具合などを修正しました',
      },
    ],
  },
  {
    version: 'v1.4.0',
    date: '2026.12.13',
    title: 'ワンタップで台情報（解析サイト）を開ける機能を追加',
    items: [
      {
        category: 'new',
        text: '実戦中画面・共有カタログ・機種編集画面・実戦詳細から、ワンタップで解析サイトの台情報へ飛べるようになりました',
      },
      {
        category: 'new',
        text: '設定画面から台情報のリンク先を「ちょんぼりすた」「DMMぱちタウン」の2種類で切り替えられるようにしました',
      },
    ],
  },
  {
    version: 'v1.3.1',
    date: '2026.12.13',
    title: '共有カタログの機種名・メーカー・導入月を正式表記に統一',
    items: [
      {
        category: 'fix',
        text: '共有カタログの機種名をメーカー公式・P-WORLD基準の正式名称へ統一しました（バジリスクIV・ガールズ＆パンツァー・吉宗・クレアの秘宝伝など）',
      },
      {
        category: 'fix',
        text: '一部機種のメーカー・パチンコのスペック区分・導入月の誤りを修正しました',
      },
    ],
  },
  {
    version: 'v1.3.0',
    date: '2026.12.13',
    title: '更新履歴（パッチノート）とお知らせバナーを追加',
    items: [
      {
        category: 'new',
        text: '設定画面からこれまでのアップデート内容を確認できる「更新履歴（パッチノート）」を追加しました',
      },
      {
        category: 'new',
        text: 'アプリが新しいバージョンへ更新された際、上部のお知らせバナーからそのまま変更内容を確認できるようになりました',
      },
      {
        category: 'improve',
        text: 'アプリ内のバージョン表記を vX.Y.Z 形式に統一しました',
      },
    ],
  },
  {
    version: 'v1.2.1',
    date: '2026.12.13',
    title: '実戦画面の2タブ統合と操作性改善',
    items: [
      {
        category: 'improve',
        text: '実戦中画面を「実戦（投資＋小役）」と「記録（当たり履歴・設定・メモ）」の2タブに統合し、片手での切り替えをスムーズにしました',
      },
      {
        category: 'new',
        text: '実戦中の記録タブから確定・推定設定タグや挙動メモをそのまま編集できるようになりました',
      },
      {
        category: 'improve',
        text: '実戦開始時の機種選択・検索の使い勝手を改善しました',
      },
      {
        category: 'fix',
        text: '細かな表示崩れを修正しました',
      },
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026.12.13',
    title: 'マイリスト・設定画面の全面リニューアル',
    items: [
      {
        category: 'improve',
        text: 'マイリスト・設定・実戦編集画面をサブ画面構成に整理し、目的の項目に迷わずアクセスできるよう改善しました',
      },
      {
        category: 'new',
        text: 'バックアップ画面から実戦データのCSV書き出しができるようになりました',
      },
      {
        category: 'improve',
        text: 'サブ画面でブラウザの戻る操作・スワイプ戻りに対応しました',
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026.12.13',
    title: '機種ランキング（マイティア表）機能を追加',
    items: [
      {
        category: 'new',
        text: 'マイリストに「機種ランキング」機能を追加しました。お気に入り機種の評価やメモを整理でき、GitHubクラウド同期にも対応しています',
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

export const LATEST_CHANGELOG: ChangelogEntry = CHANGELOG[0];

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
