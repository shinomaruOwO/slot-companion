# Antigravity Cloud Automations 運用ガイド

スロログ（`shinomaruOwO/slot-companion`）の定期データ更新は、更新頻度と負荷に応じて **Antigravity Cloud Automations（Remote Agents）の2本立て** で運用しています。

---

## 1. 確定構成（2本立て）

| 自動化名 | スケジュール | 更新対象 | 反映先 |
| :--- | :--- | :--- | :--- |
| **① スロログ週刊カタログ・ニュース更新** | **毎週日曜 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）** | `data/presets/*.json` / `data/news.json` | `npm run verify` 通過後に `main` へ反映 |
| **② スロログ月次来店・イベント更新** | **毎月1日 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 1 * *`）** | `data/visits.json` / `data/hall-events.json`（必要時に `data/halls/*.json`） | `npm run halls:audit` ＋ `npm run verify` 通過後に `main` へ反映 |

- **Project**：どちらも **`shinomaruOwO/slot-companion`**（`Standalone` は選択しない）。
- **`public/presets/` は `.gitignore` 対象のため絶対にステージしない**（GitHub Pages デプロイ時に `deploy.yml` で自動生成されます）。
- 旧単体オートメーション（ローカル sidecar の `slot-catalog-newsletter` / `visit-schedule-update`、および旧クラウド単体ジョブ）は二重実行防止のため **削除・無効** にします。
- GitHub Actions のデータ更新ワークフロー（`update-catalog.yml` / `update-visits.yml`）は廃止済みです（現在残っている `.github/workflows/deploy.yml` と `security.yml` は、アプリ公開とセキュリティ監査専用です）。

---

## 2. 確定版プロンプト（コピペ用）

### ① スロログ週刊カタログ・ニュース更新（毎週日曜 9:00 JST）

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md のセクション1〜5および客観トーンルールに従い、毎週日曜の週次更新を実行してください。

(1) Web検索で今週・来月の新台スロット導入情報、および直近3ヶ月以内または話題の既存スロット機種の最新解析（公式X・ちょんぼりすた・DMMぱちタウン等）を調査し、data/presets/*.json を更新する（既存エントリの必須項目は破壊せず、不明な数値は捏造しない）。
(2) data/news.json の配列先頭に最新号「パチスロニュース」を追加する。重要トピック・設定差速報は詳細記事として headline・detail に加えて paragraphs（本文段落）・table（設定別などの数値表。不明な値は「-」とし捏造しない）を盛り込み、原則すべての記事に参照元URL（sourceUrl / sourceLabel。直リンク優先、複数ソース統合時は検索リンク可・URL捏造禁止）を記載する。掲載するのは新台の導入予定・公式発表や最新解析で新たに判明した設定差などパチスロ界の新情報のみとし、アプリの機能追加・UI変更・カタログ整備報告などのパッチノート的内容は絶対に記載しない。
(3) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(4) すべてパスした場合のみ、data/presets と data/news.json の変更をコミットし（public/presets は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。未検証の変更や他ファイルの変更は絶対に push しない。
```

### ② スロログ月次来店・イベント更新（毎月1日 9:00 JST）

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md のセクション6〜7に従い、毎月1日の月次来店・店舗イベント更新を実行してください。

(1) スロパチステーション公式（https://777.slopachi-station.com/ および各演者スケジュール）とセブンズTV公式（https://sevens-tv.com/ / https://sevens-tv.net/schedule.html）から当月・翌月の全国来店スケジュールを調査し、data/visits.json を更新する（未確認の店舗名・日程は捏造せず、店舗名未公開は hallName を空文字、前月以前のエントリは整理）。
(2) 関東3都県（東京都・神奈川県・埼玉県）の取材・周年・グランド/リニューアルオープン情報を調査し、data/hall-events.json を更新する（前月以前の過去エントリは整理）。その際、data/halls/*.json に載っている133店舗を1店ずつ個別巡回することはせず、DMMぱちタウン（関東取材一覧）・みんパチ・でちゃう・P-WORLD等の「エリア・媒体一覧」から当月分を一括抽出する（未確認の情報は捏造しない）。
(3) npm run halls:audit を実行して店舗カタログの健全性と未掲載店舗候補を確認する（visits.json に登場する主要関東店舗で未掲載があれば必要に応じて data/halls/*.json に追記）。
(4) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(5) すべてパスした場合のみ、data/visits.json・data/hall-events.json（および必要な data/halls/*.json 追記）の変更をコミットし（public/presets は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。未検証の変更や他ファイルの変更は絶対に push しない。
```

---

## 3. 再設定時の手順と注意点

1. ブラウザで [https://antigravity.google](https://antigravity.google) を開き、`shinomaruOwO/slot-companion` を GitHub 連携プロジェクトとして選択します。
   - Cloud Automations の利用には、対象プラン（Google AI Pro / Google AI Ultra、または Hosted Remote Agents が有効な法人プラン等）が必要です。
2. Automations 画面で **`Project` 欄は `Standalone` ではなく必ず `shinomaruOwO/slot-companion` を選択**します（`Standalone` では `data/` の編集や `git push` ができません）。
3. 作成直後は安全のため **Paused（一時停止）** 状態になるため、**1回手動テスト実行（Run Now）** を行い以下を確認してから **Enabled / Active（有効）** に切り替えます。
   - `.agents/skills/catalog-spec-maintenance/SKILL.md` を参照できているか
   - `npm run verify`（月次は加えて `npm run halls:audit`）がすべてパスしているか
   - `git push origin main`（または PR 作成）まで完了し、GitHub Actions の `Deploy to GitHub Pages` が走っているか
