# バージョニング・パッチノート運用ルール

## バージョン番号の形式（`vX.Y.Z`）
セマンティックバージョニングに従い、3桁の `X.Y.Z` で管理する（アプリ内表示は先頭に `v` を付与）。

- **X（メジャー）**: アプリ全体の大規模刷新・互換性を壊す構造変更。
- **Y（マイナー）**: ユーザーに見える新機能追加・大きな画面や体験の改善（例: `4.5.0` → `4.6.0`）。`Y` を上げたら `Z` は `0` にリセットする。
- **Z（パッチ）**: 不具合修正・軽微なUI調整・機種プリセットデータの追加／修正（例: `4.5.0` → `4.5.1`）。

## 一元管理ルール
- バージョン番号の正（Single Source of Truth）は `package.json` の `version` とする。
- `vite.config.ts` は `package.json` の `version` を読み込み `__APP_VERSION__`（`vX.Y.Z`）としてアプリ全体に注入する。
- バージョンアップ時は原則以下をセットで更新する：
  1. `package.json` の `version`
  2. `src/data/changelog.ts` の `CHANGELOG` 先頭エントリ（`version` は `v${package.json.version}` に一致させる）
  3. `src/data/changelogMeta.ts` の `LATEST_CHANGELOG_VERSION` / `LATEST_CHANGELOG_TITLE`（`changelog.ts` 先頭と一致させる）
  4. `package-lock.json` のバージョン（`npm install --package-lock-only --ignore-scripts` で同期する）

## 作業完了時のチェック
- 機能追加・改善を実装したら、完了報告の前に上記の `package.json` / `changelog.ts` / `package-lock.json` を更新する（更新漏れがないか自分で確認する）。
- `npm run verify`（`lint` / `fitness:check` / `test` / `build` / `budget:check`）をすべて通してから完了を報告する。

## パッチノート記載基準
- **X / Y が上がるリリース**: 必ず `src/data/changelog.ts` に追記する。
- **Z が上がるリリース**: ユーザー（共有相手）に伝わる不具合修正・操作変更・機種追加がある場合に追記する（内部リファクタリングのみの場合は省略可）。
- 項目は専門用語を避け、ユーザーが「何が変わったか」をすぐ理解できる簡潔な日本語で 1〜4 項目程度にまとめる。
