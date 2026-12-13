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
 * 友達にも伝わるよう、新機能・操作変更・大きな修正を中心に記載する。
 */
export const CHANGELOG: ChangelogEntry[] = [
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
        text: '細かな表示崩れや設定画面のバージョン表記を整理しました',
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
    version: 'v1.0.7',
    date: '2026.12.13',
    title: '機種プリセットカタログを大幅拡充',
    items: [
      {
        category: 'new',
        text: 'スマスロ（AT / A+ART / BT）・ジャグラー・メダル機・パチンコのプリセット機種データを大幅に追加しました',
      },
      {
        category: 'improve',
        text: 'カタログデータをカテゴリ別に分割し、読み込みを高速化しました',
      },
    ],
  },
  {
    version: 'v1.0.6',
    date: '2026.12.13',
    title: 'データ分析グラフの見やすさを改善',
    items: [
      {
        category: 'improve',
        text: 'スランプグラフ・日別／月別棒グラフ・ランキングパネルのレイアウトとレスポンシブ表示を調整しました',
      },
    ],
  },
  {
    version: 'v1.0.3',
    date: '2026.12.12',
    title: 'PC・タブレットの大画面レイアウトに対応',
    items: [
      {
        category: 'new',
        text: 'PCやタブレットなど横幅の広い画面向けにサイドナビゲーションを追加し、大画面でも快適に閲覧・入力できるようになりました',
      },
    ],
  },
  {
    version: 'v1.0.1',
    date: '2026.12.11',
    title: '内蔵機種プリセットカタログを導入',
    items: [
      {
        category: 'new',
        text: 'アプリ内蔵のプリセット一覧から機種をワンタップで登録できるようになりました',
      },
    ],
  },
  {
    version: 'v0.9.x',
    date: '2026.12.09',
    title: '「スロログ」正式名称化・ライトモード・PWA更新機能',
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
