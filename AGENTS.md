# スロログ（slot-companion）運用方針・エージェント共通ルール

このリポジトリ（`shinomaruOwO/slot-companion`）を開くエージェントは、ローカル環境・クラウド環境を問わず以下の運用方針を前提に作業すること。

---

## 1. 開発と定期更新の棲み分け

- **ローカル環境（PC / Antigravity App）**：アプリ本体の開発・UI確認・即時テストのメイン環境。
  - ローカル自動化（sidecar：`slot-catalog-newsletter` / `visit-schedule-update`）は無効のままにし、定期実行はローカルに新規作成しない。
- **クラウド環境（Antigravity Web / Cloud Automations）**：定期更新専用（日曜＋金曜の週次2本立て）。
  1. **「スロログ週刊カタログ・ニュース更新」**（プロジェクト：`shinomaruOwO/slot-companion` / **毎週日曜 9:00 JST**）
     - 内容：機種カタログ（`data/presets/*.json`）・パチスロニュース（`data/news.json`）を更新し、`npm run verify` 通過後に `main` へ反映。
  2. **「スロログ週間来店・イベント更新」**（プロジェクト：`shinomaruOwO/slot-companion` / **毎週金曜 9:00 JST**）
     - 内容：来店スケジュール（`data/visits.json`）・関東3都県の取材/周年/オープン（`data/hall-events.json`、および必要時の `data/halls/*.json`）をエリア・媒体一覧から一括抽出し、`npm run halls:audit` と `npm run verify` 通過後に `main` へ反映。
- **GitHub Actions**（アプリ配信・安全検査専用。データ更新には使用しない）：
  - 旧データ更新ワークフロー（`update-catalog.yml` / `update-visits.yml`）は廃止済み。
  - `.github/workflows/deploy.yml`：`main` への push（および手動実行）をトリガーに検証・ビルドし、GitHub Pages へ自動デプロイする。
  - `.github/workflows/security.yml`：PR / `main` push / 毎週水曜 9:00（JST）に依存脆弱性監査（`npm audit`）・`npm run verify`・シークレット検査（Gitleaks）を実行する。
  - `.github/workflows/prune-events.yml`：毎週月曜・木曜 6:00（JST）に `npm run events:prune` を実行し、開催から90日以上経過した過去イベントを自動整理する（差分がある時のみコミット＆push）。

---

## 2. Git 運用・競合防止ルール

- クラウド定期更新が金曜・日曜に `main` を更新するため、**ローカル作業開始時および `git push` 前には必ず `git pull --rebase origin main`** で最新を取り込む。
- 変更作業後は必ず **`npm run verify`**（`lint` / `fitness:check` / `data:audit` / `test` / `build` / `budget:check`）を実行し、全チェックがパスすることを確認する。
- **変更時の横断テスト・E2E 検証ルール**：
  - 機能・上限値・データ構造を変更した際は、UI だけでなく保存・正規化・バックアップ・同期（`src/db/normalize.ts` / `backup.ts` / `syncMerge.ts` 等）まで横断確認し、該当する単体テストを必ず追加する。
  - UI・レイアウト・画面操作を変更した際は、`npm run verify` に加えて **`npm run test:e2e`**（Playwright 390px 実ブラウザ検証）も必ず実行する。
  - 大きな画面レイアウト変更や複数案がある場合は、先にプレビューで方向性をすり合わせてから実装する。
- コミット前に `git status --short` を確認し、関係ないファイルやバックアップ JSON が混入していないことを確かめる（`public/presets/` は `.gitignore` 対象のためステージしない）。
- **パッチノート・バージョン更新の徹底**：ユーザーに見える機能追加・UI改善・不具合修正・機種追加を行った際は、**コミット前に必ず [バージョニング・パッチノート運用ルール](.agents/rules/versioning.md) に従い `package.json` / `package-lock.json` / `src/data/changelog.ts` / `src/data/changelogMeta.ts` の4点セットを更新する**こと（同日内の直前変更への微調整は最新パッチノートへ統合し、独立した変更セットや別日リリースは新規バージョンを追加するなど、ルールに従い判断する）。
- 検証通過後は原則エージェント側で `git commit` および `git push` まで実行する（環境制約で実行不可の場合は、ユーザーへ実行コマンドを提示する）。

---

## 3. 主要ルール・ドキュメント参照先

- [デザインコンセプト & アーキテクチャ指針](docs/DESIGN_CONCEPT.md)
- [UX品質・操作・画面遷移要件定義書](docs/UX_REQUIREMENTS.md)
- [工芸品レベルUI/UX・公式AI設計スキル](.agents/skills/craft-mobile-pwa-ux/SKILL.md)
- [デザイン・意図的仕様ルール（エージェント用）](.agents/rules/design-concept.md)
- [Git 運用ルール](.agents/rules/git-workflow.md)
- [バージョニング・パッチノート運用ルール](.agents/rules/versioning.md)
- [カタログ・ニュース・来店スケジュール保守基準](.agents/skills/catalog-spec-maintenance/SKILL.md)
- [Cloud Automations 運用ガイド](docs/cloud-automations-setup.md)
