# Antigravity Cloud Automations 移行ガイド

PC を閉じていても（オフライン／電源オフでも）定期実行から `main` 反映・GitHub Pages 自動デプロイまで完結させるため、**Antigravity Cloud Automations（Remote Agents）** へ移行する手順と、そのまま貼り付けられるプロンプト集です。

---

## 事前準備（リポジトリ側）

以下はリポジトリに反映済みです。

- GitHub Actions（`.github/workflows/update-catalog.yml` / `.github/workflows/update-visits.yml`）の定期実行（`schedule`）を停止し、手動バックアップ専用（`workflow_dispatch`）に変更済み
- クラウド環境から品質ガイドラインを参照できるよう、`.gitignore` を調整して `.agents/skills/catalog-spec-maintenance/SKILL.md` を Git 追跡対象に設定済み

> ※ まだ `git push` していない変更がある場合は、先にローカルから `main` へ push してください。

---

## 1. ローカル自動化（2件）をオフにする

二重実行を防ぐため、Antigravity App の Automations 画面（またはチャット内のカード）で以下 2 件を **オフ（無効）** にします。

- `スロログ 解析・ニュース自動更新（週2回）`（ID: `slot-catalog-newsletter`）
- `スロログ 来店スケジュール定期更新`（ID: `visit-schedule-update`）

---

## 2. Antigravity Web で GitHub リポジトリをプロジェクト追加する

1. ブラウザで [https://antigravity.google](https://antigravity.google) を開いてログインします。
   - Cloud Automations の利用には、対象プラン（Google AI Pro / Google AI Ultra、または Hosted Remote Agents が有効な法人プラン等）が必要です。
2. GitHub 連携（OAuth）でリポジトリ **`shinomaruOwO/slot-companion`** を接続し、**Projects（または新規プロジェクト作成）→ `From GitHub repo…` から `shinomaruOwO/slot-companion` をプロジェクトとして追加**します。
3. **Automations** タブ（またはチャットで `/automation`）を開き、作成画面の **`Project` 欄は `Standalone` ではなく、必ず追加した `shinomaruOwO/slot-companion` を選択**します。
   - `Standalone` はリポジトリに紐づかない空の実行環境のため、`data/` の編集や `git push` ができません。

---

## 3. 登録する Cloud Automations（毎週日曜・週1回）

Web UI で曜日を 1 つしか選べない前提にあわせ、**毎週日曜 9:00（`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）** の週 1 回運用にしています。  
自動化は「カタログ＋ニュース」と「来店スケジュール」の 2 件に分けても、下の **一括更新 1 件** にまとめても問題ありません。

### ① スロログ 解析・ニュース自動更新（毎週日曜）

- **Project**：`shinomaruOwO/slot-companion`（`Standalone` は選択しない）
- **スケジュール**：毎週 **日曜 9:00**（タイムゾーン：`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）
- **プロンプト（そのまま貼り付け）**：

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md の手順・客観トーンルールに従い、毎週日曜の定期更新を実行してください。

(1) Web検索で今週・来月の新台スロット導入情報、および直近3ヶ月以内または話題の既存スロット機種の最新解析（公式X・ちょんぼりすた・DMMぱちタウン等）を調査し、data/presets/*.json を更新する（既存エントリの必須項目は破壊せず、不明な数値は捏造しない）。
(2) data/news.json の配列先頭に最新号「パチスロニュース」を追加する。重要トピック・設定差速報は詳細記事として headline・detail に加えて paragraphs（本文段落）・table（設定別などの数値表。不明な値は「-」とし捏造しない）を盛り込み、原則すべての記事に参照元URL（sourceUrl / sourceLabel。調査元ページの直リンク優先、複数ソース統合時は検索リンク可・URL捏造禁止）を記載する。掲載するのは新台の導入予定・公式発表や最新解析で新たに判明した設定差などパチスロ界の新情報のみとし、アプリの機能追加・UI変更・カタログ整備報告などのパッチノート的内容は絶対に記載しない。
(3) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(4) すべてパスした場合のみ、data/presets と data/news.json の変更をコミットし（public/presets は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。未検証の変更や他ファイルの変更は絶対に push しない。
```

---

### ② スロログ 来店スケジュール定期更新（毎週日曜／または毎月1日）

- **Project**：`shinomaruOwO/slot-companion`（`Standalone` は選択しない）
- **スケジュール**：毎週 **日曜 9:00**（タイムゾーン：`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）、または **毎月 1日 9:00**
- **プロンプト（そのまま貼り付け）**：

```text
リポジトリルートの .agents/skills/catalog-spec-maintenance/SKILL.md のセクション6（来店スケジュール更新手順）を読み、スロログ（slot-companion）の来店スケジュール（data/visits.json）を更新してください。

(1) スロパチステーション公式（https://777.slopachi-station.com/ およびいそまる・よしき・じゃんじゃん・れんじろう・るいべえ・じゅりそん各スケジュール）とセブンズTV公式（https://sevens-tv.com/ / https://sevens-tv.net/schedule.html）から当月・翌月の全国来店スケジュールを調査して data/visits.json を更新する。
(2) 未確認の店舗名や日程は絶対に捏造せず、店舗名未公開の場合は hallName を空文字にして prefecture と area のみ記載する。前月以前の過去エントリは整理する。
(3) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(4) 変更があり全チェックを通過した場合のみ、git add data/visits.json でコミットし（public/presets/visits.json は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。
```

---

### ③（代替）1件にまとめる場合：スロログ 毎週日曜 一括更新

自動化を 1 件だけで管理したい場合は、上記 ①② の代わりに以下 1 件を登録します。

- **Project**：`shinomaruOwO/slot-companion`（`Standalone` は選択しない）
- **スケジュール**：毎週 **日曜 9:00**（タイムゾーン：`Asia/Tokyo` / `CRON_TZ=Asia/Tokyo 0 9 * * 0`）
- **プロンプト（そのまま貼り付け）**：

```text
リポジトリルートにて .agents/skills/catalog-spec-maintenance/SKILL.md の手順・客観トーンルールに従い、毎週日曜の定期一括更新を実行してください。

(1) Web検索で今週・来月の新台スロット導入情報、および直近3ヶ月以内または話題の既存スロット機種の最新解析（公式X・ちょんぼりすた・DMMぱちタウン等）を調査し、data/presets/*.json を更新する（既存エントリの必須項目は破壊せず、不明な数値は捏造しない）。
(2) data/news.json の配列先頭に最新号「パチスロニュース」を追加する。重要トピック・設定差速報は詳細記事として headline・detail に加えて paragraphs（本文段落）・table（設定別などの数値表。不明な値は「-」とし捏造しない）を盛り込み、原則すべての記事に参照元URL（sourceUrl / sourceLabel。直リンク優先、複数ソース統合時は検索リンク可・URL捏造禁止）を記載する。掲載するのは新台の導入予定・公式発表や最新解析で新たに判明した設定差などパチスロ界の新情報のみとし、アプリの機能追加・UI変更・カタログ整備報告などのパッチノート的内容は絶対に記載しない。
(3) SKILL.md セクション6に従い、スロパチステーション公式（https://777.slopachi-station.com/ および各演者スケジュール）とセブンズTV公式（https://sevens-tv.com/ / https://sevens-tv.net/schedule.html）から当月・翌月の全国来店スケジュールを調査し、data/visits.json を更新する（未確認の店舗名・日程は捏造せず、店舗名未公開は hallName を空文字、前月以前のエントリは整理）。
(4) npm run verify を実行して全チェック（lint / fitness:check / test / build / budget:check）がパスすることを確認する。
(5) すべてパスした場合のみ、data/presets・data/news.json・data/visits.json の変更をコミットし（public/presets は .gitignore 対象のためステージしない）、git pull --rebase origin main のうえで git push origin main して GitHub Pages へ自動デプロイする。main への直接 push が許可されない設定の場合は作業ブランチに push して PR を作成する。未検証の変更や他ファイルの変更は絶対に push しない。
```

---

## 4. テスト実行と有効化（重要）

Cloud Automations は安全のため作成直後は **Paused（一時停止）** 状態です。

1. 各自動化で **1回手動テスト実行（Run Now）** を行い、以下を確認します。
   - `.agents/skills/catalog-spec-maintenance/SKILL.md` を参照できているか
   - `npm run verify` がすべてパスしているか
   - `git push origin main`（または PR 作成）まで完了し、GitHub Actions の `Deploy to GitHub Pages` が走っているか
2. 問題なければ状態を **Enabled / Active（有効）** に切り替えます。
3. 今後もし Cloud Automations 側を一時停止したい場合は、GitHub の **Actions** タブから `Auto Update Machine Catalog & News` / `Auto Update Visit Schedule` を手動実行できます（要 `GEMINI_API_KEY` Secret）。
