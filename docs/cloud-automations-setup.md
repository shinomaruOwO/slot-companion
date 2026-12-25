# Antigravity Cloud Automations 運用ガイド

スロログ（`shinomaruOwO/slot-companion`）の定期データ更新は、更新頻度と負荷に応じて **Antigravity Cloud Automations（Remote Agents）の2本立て** で運用しています。

---

## 1. 確定構成（2本立て）

| 自動化名 | スケジュール | 更新対象 | 反映先 |
| :--- | :--- | :--- | :--- |
| **① スロログ週刊カタログ・ニュース更新** | **毎週日曜 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）** | `data/presets/*.json` / `data/news.json` | `npm run verify` 通過後に `main` へ反映 |
| **② スロログ週間来店・イベント更新** | **毎週金曜 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 5`）** | `data/visits.json` / `data/hall-events.json`（必要時に `data/halls/*.json`） | `npm run halls:audit` ＋ `npm run verify` 通過後に `main` へ反映 |

- **Project**：どちらも **`shinomaruOwO/slot-companion`**（`Standalone` は選択しない）。
- **運用ルール変更時のメンテナンスフリー設計**：
  - Cloud Automations のプロンプト自体は、リポジトリ内の [`.agents/skills/catalog-spec-maintenance/SKILL.md`](../.agents/skills/catalog-spec-maintenance/SKILL.md) を参照する短い固定文にしてあります。
  - 今後ルールや対象を追加・変更したい場合は、リポジトリ側の `SKILL.md` を更新するだけで次回の自動実行から反映されます（Cloud Automations 画面側のプロンプトを毎回書き換える必要はありません）。
- **`public/presets/` は `.gitignore` 対象のため絶対にステージしない**（GitHub Pages デプロイ時に `deploy.yml` で自動生成されます）。
- 旧単体オートメーション（ローカル sidecar の `slot-catalog-newsletter` / `visit-schedule-update`、および旧クラウド単体ジョブ）は二重実行防止のため **削除・無効** にします。
- GitHub Actions のデータ更新ワークフロー（`update-catalog.yml` / `update-visits.yml`）は廃止済みです（現在残っている `.github/workflows/deploy.yml` と `security.yml` は、アプリ公開とセキュリティ監査専用です）。

---

## 2. 確定版プロンプト（固定・コピペ用）

### ① スロログ週刊カタログ・ニュース更新（毎週日曜 9:00 JST）

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md の最新手順（特にセクション1〜5）に従い、今週の機種カタログ（data/presets/*.json）とパチスロニュース（data/news.json）を更新してください。
推測や未確認の数値・URL（特に infoUrls）は絶対に記載せず、完了後は npm run verify を実行して全チェックがパスした場合のみ、public/presets/ を除いてコミットし、git pull --rebase origin main のうえで git push origin main してください（直push不可時はPR作成）。
```

### ② スロログ週間来店・イベント更新（毎週金曜 9:00 JST）

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md の最新手順（特にセクション6〜7）に従い、最新の来店スケジュール（data/visits.json）と関東3都県の取材・周年・オープン（data/hall-events.json）を更新してください。
店舗カタログ掲載店を1店ずつ個別巡回せず、エリア・媒体一覧から一括抽出し、未確認情報は捏造しないでください。完了後は npm run halls:audit と npm run verify を実行して全チェックがパスした場合のみ、public/presets/ を除いてコミットし、git pull --rebase origin main のうえで git push origin main してください（直push不可時はPR作成）。
```

---

## 3. 再設定時の手順と注意点

1. ブラウザで [https://antigravity.google](https://antigravity.google) を開き、`shinomaruOwO/slot-companion` を GitHub 連携プロジェクトとして選択します。
   - Cloud Automations の利用には、対象プラン（Google AI Pro / Google AI Ultra、または Hosted Remote Agents が有効な法人プラン等）が必要です。
2. Automations 画面で **`Project` 欄は `Standalone` ではなく必ず `shinomaruOwO/slot-companion` を選択**します（`Standalone` では `data/` の編集や `git push` ができません）。
3. 作成直後は安全のため **Paused（一時停止）** 状態になるため、**1回手動テスト実行（Run Now）** を行い以下を確認してから **Enabled / Active（有効）** に切り替えます。
   - `.agents/skills/catalog-spec-maintenance/SKILL.md` を参照できているか
   - `npm run verify`（②は加えて `npm run halls:audit`）がすべてパスしているか
   - `git push origin main`（または PR 作成）まで完了し、GitHub Actions の `Deploy to GitHub Pages` が走っているか
