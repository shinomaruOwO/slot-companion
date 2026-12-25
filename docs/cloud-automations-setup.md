# Antigravity Cloud Automations 運用ガイド

スロログ（`shinomaruOwO/slot-companion`）の定期データ更新（機種カタログ・パチスロニュース・来店スケジュール）は、**Antigravity Cloud Automations（Remote Agents）** に完全一本化して運用しています。

---

## 1. 確定構成

| 項目 | 設定値 |
| :--- | :--- |
| 自動化名 | **スロログ統合定期更新** |
| Project | **`shinomaruOwO/slot-companion`**（`Standalone` は選択しない） |
| スケジュール | **毎週日曜 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）** |
| 更新対象 | `data/presets/*.json` / `data/news.json` / `data/visits.json` / `data/hall-events.json`（`public/presets/` は `.gitignore` 対象のためステージしない） |
| 反映先 | `npm run verify` 通過後に `main` へ反映（直 push 不可時は PR 作成）→ GitHub Actions（`deploy.yml`）で GitHub Pages へ自動デプロイ |

- ローカル自動化（sidecar：`slot-catalog-newsletter` / `visit-schedule-update`）は二重実行防止のため **オフ（無効）** のまま維持します。
- 旧 GitHub Actions 定期更新ワークフロー（`update-catalog.yml` / `update-visits.yml`）および関連 Gemini 更新スクリプトは廃止済みです。

---

## 2. 確定版プロンプト（再設定・確認用）

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md の手順・客観トーンルールに従い、毎週日曜の定期一括更新を実行してください。

(1) Web検索で今週・来月の新台スロット導入情報、および直近3ヶ月以内または話題の既存スロット機種の最新解析（公式X・ちょんぼりすた・DMMぱちタウン等）を調査し、data/presets/*.json を更新する（既存エントリの必須項目は破壊せず、不明な数値は捏造しない）。
(2) data/news.json の配列先頭に最新号「パチスロニュース」を追加する。重要トピック・設定差速報は詳細記事として headline・detail に加えて paragraphs（本文段落）・table（設定別などの数値表。不明な値は「-」とし捏造しない）を盛り込み、原則すべての記事に参照元URL（sourceUrl / sourceLabel。直リンク優先、複数ソース統合時は検索リンク可・URL捏造禁止）を記載する。掲載するのは新台の導入予定・公式発表や最新解析で新たに判明した設定差などパチスロ界の新情報のみとし、アプリの機能追加・UI変更・カタログ整備報告などのパッチノート的内容は絶対に記載しない。
(3) SKILL.md セクション6に従い、スロパチステーション公式（https://777.slopachi-station.com/ および各演者スケジュール）とセブンズTV公式（https://sevens-tv.com/ / https://sevens-tv.net/schedule.html）から当月・翌月の全国来店スケジュールを調査し、data/visits.json を更新する（未確認の店舗名・日程は捏造せず、店舗名未公開は hallName を空文字、前月以前のエントリは整理）。
(4) SKILL.md セクション7に従い、関東3都県（東京都・神奈川県・埼玉県）の取材・周年・オープン情報を調査して data/hall-events.json を更新し、npm run halls:audit で店舗カタログの健全性と未掲載店舗候補を確認する。
(5) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(6) すべてパスした場合のみ、data/presets・data/news.json・data/visits.json・data/hall-events.json（および必要な data/halls/*.json 追記）の変更をコミットし（public/presets は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。未検証の変更や他ファイルの変更は絶対に push しない。
```

---

## 3. 再設定時の手順と注意点

1. ブラウザで [https://antigravity.google](https://antigravity.google) を開き、`shinomaruOwO/slot-companion` を GitHub 連携プロジェクトとして選択します。
   - Cloud Automations の利用には、対象プラン（Google AI Pro / Google AI Ultra、または Hosted Remote Agents が有効な法人プラン等）が必要です。
2. Automations 画面で **`Project` 欄は `Standalone` ではなく必ず `shinomaruOwO/slot-companion` を選択**します（`Standalone` では `data/` の編集や `git push` ができません）。
3. 作成直後は安全のため **Paused（一時停止）** 状態になるため、**1回手動テスト実行（Run Now）** を行い以下を確認してから **Enabled / Active（有効）** に切り替えます。
   - `.agents/skills/catalog-spec-maintenance/SKILL.md` を参照できているか
   - `npm run verify` がすべてパスしているか
   - `git push origin main`（または PR 作成）まで完了し、GitHub Actions の `Deploy to GitHub Pages` が走っているか
