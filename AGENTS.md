# スロログ（slot-companion）運用方針・エージェント共通ルール

このリポジトリ（`shinomaruOwO/slot-companion`）を開くエージェントは、ローカル環境・クラウド環境を問わず以下の運用方針を前提に作業すること。

---

## 1. 開発と定期更新の棲み分け

- **ローカル環境（PC / Antigravity App）**：アプリ本体の開発・UI確認・即時テストのメイン環境。
  - ローカル自動化（sidecar：`slot-catalog-newsletter` / `visit-schedule-update`）は無効のままにし、定期実行はローカルに新規作成しない。
- **クラウド環境（Antigravity Web / Cloud Automations）**：定期更新専用。
  - 自動化名：**「スロログ統合定期更新」**（プロジェクト：`shinomaruOwO/slot-companion`）
  - スケジュール：**毎週日曜 9:00（JST）**
  - 内容：機種カタログ（`data/presets/*.json`）・パチスロニュース（`data/news.json`）・来店スケジュール（`data/visits.json`）を一括調査・更新し、`npm run verify` 通過後に `main` へ反映（直 push 不可の場合は PR 作成）する。
- **GitHub Actions**：
  - `.github/workflows/update-catalog.yml` / `.github/workflows/update-visits.yml` は手動バックアップ（`workflow_dispatch`）専用とし、定期実行（`schedule`）は有効化しない。
  - `main` への push をトリガーに `.github/workflows/deploy.yml` が GitHub Pages へ自動デプロイする。

---

## 2. Git 運用・競合防止ルール

- クラウド定期更新が日曜に `main` を更新するため、**ローカル作業開始時および `git push` 前には必ず `git pull --rebase origin main`** で最新を取り込む。
- 変更作業後は必ず **`npm run verify`**（`lint` / `fitness:check` / `test` / `build` / `budget:check`）を実行し、全チェックがパスすることを確認する。
- コミット前に `git status --short` を確認し、関係ないファイルやバックアップ JSON が混入していないことを確かめる（`public/presets/` は `.gitignore` 対象のためステージしない）。
- 検証通過後は原則エージェント側で `git commit` および `git push` まで実行する（環境制約で実行不可の場合は、ユーザーへ実行コマンドを提示する）。

---

## 3. 主要ルール・ドキュメント参照先

- [デザインコンセプト・意図的仕様ルール](.agents/rules/design-concept.md)
- [Git 運用ルール](.agents/rules/git-workflow.md)
- [カタログ・ニュース・来店スケジュール保守基準](.agents/skills/catalog-spec-maintenance/SKILL.md)
- [Cloud Automations 設定・プロンプト集](docs/cloud-automations-setup.md)
