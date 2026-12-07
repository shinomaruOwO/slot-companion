import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Smartphone, Upload, AlertTriangle } from 'lucide-react';
import { db } from '../../db/database';
import {
  downloadBackupJson,
  exportBackupPayload,
  importBackupPayload,
  validateBackupJson,
} from '../../db/backup';
import type { BackupPayload } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';

interface SettingsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SettingsScreen({ onNotify }: SettingsScreenProps) {
  const counts = useLiveQuery(async () => {
    const [halls, machines, sessions, counters] = await Promise.all([
      db.halls.count(),
      db.machines.count(),
      db.sessions.count(),
      db.counterRecords.count(),
    ]);
    return { halls, machines, sessions, counters };
  }, []) ?? { halls: 0, machines: 0, sessions: 0, counters: 0 };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [importing, setImporting] = useState(false);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const handleExport = async () => {
    const payload = await exportBackupPayload();
    downloadBackupJson(payload);
    onNotify('バックアップJSONを書き出しました');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      if (!result.ok) {
        onNotify(result.error, 'error');
        return;
      }
      setPendingImport(result.payload);
    } catch {
      onNotify('ファイルの読み込みに失敗しました', 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      await importBackupPayload(pendingImport);
      setPendingImport(null);
      onNotify('バックアップを復元しました');
    } catch {
      onNotify('復元の保存中にエラーが発生しました', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-hairline px-4 py-3.5">
        <h1 className="text-[18px] font-semibold tracking-tight text-chalk">設定とバックアップ</h1>
        <p className="mt-0.5 text-[12px] text-pewter">
          すべてのデータはこの端末内の IndexedDB にオフライン保存されています
        </p>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 pb-28">
        {/* 保存データ状況 */}
        <section>
          <h2 className="text-[13px] font-medium text-pewter">端末内の保存件数</h2>
          <div className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
            <div className="bg-panel px-3.5 py-3">
              <div className="text-[11px] text-pewter">実戦記録</div>
              <div className="mt-0.5 font-num text-[22px] font-semibold text-chalk">
                {counts.sessions}
              </div>
            </div>
            <div className="bg-panel px-3.5 py-3">
              <div className="text-[11px] text-pewter">店舗プリセット</div>
              <div className="mt-0.5 font-num text-[22px] font-semibold text-chalk">
                {counts.halls}
              </div>
            </div>
            <div className="bg-panel px-3.5 py-3">
              <div className="text-[11px] text-pewter">機種プリセット</div>
              <div className="mt-0.5 font-num text-[22px] font-semibold text-chalk">
                {counts.machines}
              </div>
            </div>
            <div className="bg-panel px-3.5 py-3">
              <div className="text-[11px] text-pewter">判別ログ</div>
              <div className="mt-0.5 font-num text-[22px] font-semibold text-chalk">
                {counts.counters}
              </div>
            </div>
          </div>
        </section>

        {/* JSON エクスポート / インポート */}
        <section>
          <h2 className="text-[13px] font-medium text-pewter">JSONバックアップ</h2>
          <div className="mt-2 space-y-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
            >
              <div className="flex items-center gap-3">
                <Download className="h-4 w-4 text-brass" />
                <div>
                  <div className="text-[14px] font-medium text-chalk">データを書き出す</div>
                  <div className="text-[11px] text-pewter">全実戦・店舗・機種をJSON形式で保存</div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
            >
              <div className="flex items-center gap-3">
                <Upload className="h-4 w-4 text-chalk" />
                <div>
                  <div className="text-[14px] font-medium text-chalk">データを読み込む</div>
                  <div className="text-[11px] text-pewter">保存済みJSONからデータを復元</div>
                </div>
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </section>

        {/* iPhone ホーム画面追加案内 */}
        <section className="rounded-[8px] border border-hairline bg-panel p-4">
          <div className="flex items-center gap-2 text-chalk">
            <Smartphone className="h-4 w-4 text-brass" />
            <h2 className="text-[14px] font-semibold">ホーム画面アプリ設定（PWA）</h2>
          </div>
          {isStandalone ? (
            <p className="mt-2 text-[13px] leading-relaxed text-jade">
              スタンドアロン表示で起動中です。オフライン状態でもこのまま記録・閲覧できます。
            </p>
          ) : (
            <p className="mt-2 text-[13px] leading-relaxed text-pewter">
              iPhoneのSafariで下部中央の共有ボタンから「ホーム画面に追加」を選ぶと、URLバーなしの全画面アプリとしてオフライン動作します。機種変更前には上の「データを書き出す」でバックアップを取ってください。
            </p>
          )}
        </section>

        <div className="pt-2 text-center font-num text-[11px] text-pewter/60">
          Slot Companion v0.5.0
        </div>
      </div>

      <BottomSheet
        open={pendingImport !== null}
        onClose={() => setPendingImport(null)}
        title="バックアップを復元しますか？"
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setPendingImport(null)}
              className="h-12 flex-1 rounded-[8px] border border-hairline bg-panel text-[14px] font-medium text-chalk"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={handleConfirmImport}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[14px] font-semibold text-obsidian active:bg-brass-pressed"
            >
              {importing ? '復元中…' : '上書きして復元'}
            </button>
          </div>
        }
      >
        {pendingImport && (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-[8px] border border-crimson/40 bg-crimson/10 p-3 text-[13px] text-chalk">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
              <p>
                現在の端末内データはすべて置き換わります。必要であれば先に現在のデータを書き出してから復元してください。
              </p>
            </div>
            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">書き出し日時</span>
                <span className="font-num text-chalk">
                  {new Date(pendingImport.exportedAt).toLocaleString('ja-JP')}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">実戦記録</span>
                <span className="font-num text-chalk">{pendingImport.data.sessions.length}件</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">店舗プリセット</span>
                <span className="font-num text-chalk">{pendingImport.data.halls.length}件</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">機種プリセット</span>
                <span className="font-num text-chalk">
                  {(pendingImport.data.machines ?? []).length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">判別ログ</span>
                <span className="font-num text-chalk">
                  {pendingImport.data.counterRecords.length}件
                </span>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
