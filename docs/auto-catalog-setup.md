# 新台カタログ自動更新の初回セットアップ手順（GitHub Actions ＋ Gemini API 無料枠）

この手順を完了すると、PC の電源が切れていても **毎週月曜 09:00（JST）** に最新の新台を自動調査し、テスト・ビルド通過後に **`main` へ自動反映＆GitHub Pages へ自動デプロイ** します。  
新台が追加されると、アプリを開いたときに上部に **「共通カタログに新台 ○機種 が追加されました」** のお知らせバナーが表示されます。

---

## 0. 変更を GitHub（`main`）へ反映する（手動）

GitHub Actions を有効化するため、まず今回追加・更新したファイルを VS Code などから手動で **commit & push**（`main` ブランチへ反映）してください。

---

## 1. Gemini API キーを発行する（無料・クレカ不要）

1. [Google AI Studio](https://aistudio.google.com/) に普段の Google アカウントでログインします。
2. 左メニューの **「Get API key」**（または「APIキーを取得」）を開きます。
3. **「APIキーを作成」**（Create API key）をクリックし、表示されたキー（`AIza...` で始まる文字列）をコピーします。

> **料金について**  
> Google Cloud の請求先アカウント（クレジットカード）を紐づけない限り、無料枠の範囲内でのみ動作し、上限に達してもエラーで止まるだけで自動的に課金されることはありません。

---

## 2. GitHub リポジトリに API キーを登録する

1. 自分の GitHub リポジトリページを開きます。
2. 上部タブの **「Settings」** → 左メニューの **「Secrets and variables」** → **「Actions」** を開きます。
3. **「New repository secret」** をクリックし、以下のように入力して保存します。
   - **Name**: `GEMINI_API_KEY`
   - **Secret**: 手順 1 でコピーした API キー

---

## 3. GitHub Actions に PR 作成権限を許可する（重要）

1. 同じくリポジトリの **「Settings」** → 左メニューの **「Actions」** → **「General」** を開きます。
2. 一番下の **「Workflow permissions」** 欄で以下を確認・保存します。
   - **「Read and write permissions」** を選択（またはワークフロー権限を許可）
   - **「Allow GitHub Actions to create and approve pull requests」** にチェックを入れる
   - **「Save」** をクリック

---

## 4. 動作テスト（手動実行してみる）

設定が終わったら、すぐに動作テストができます。

1. リポジトリの **「Actions」** タブを開きます。
2. 左一覧から **「Auto Update Machine Catalog」** を選択します。
3. 右側の **「Run workflow」** → 緑色の **「Run workflow」** をクリックします。
   - 空欄のまま実行すると、実行日時点の「当月＋翌月」の新台を自動調査します。
   - 特定の月だけ調べたい場合は `target_months` に `2027-01,2027-02` のように入力できます。
4. 完了後、未登録の新台が見つかれば **「Pull requests」** タブに自動で PR が作成されます。
   - 新台がすべて登録済みの場合は、PR は作られず正常終了します。
