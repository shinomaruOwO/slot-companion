import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Bell,
  Download,
  FileSpreadsheet,
  Share2,
  Upload,
} from 'lucide-react';
import { db } from '../../db/database';
import { dedupePresetsAndNormalize } from '../../db/seed';
import {
  downloadBackupJson,
  exportBackupPayload,
  getBackupReminderDays,
  getLastBackupAt,
  importBackupPayload,
  mergeBackupPayload,
  setBackupReminderDays,
  shareBackupJson,
  validateBackupJson,
} from '../../db/backup';
import type { BackupPayload } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { SubPageHeader } from '../../components/SubPageHeader';
import { scheduleAutoRepoSync } from '../../db/cloudSync';
import { useDesignPref } from '../../hooks/useDesignPref';
import { downloadSessionsCsv } from './csvExport';

interface BackupSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function BackupSubPage({ onBack, onNotify }: BackupSubPageProps) {
  const isRefined = useDesignPref() === 'refined';
  const counts =
    useLiveQuery(async () => {
      const [halls, machines, members, sessions, counters, settlements, rankings] =
        await Promise.all([
          db.halls.count(),
          db.machines.count(),
          db.members.count(),
          db.sessions.count(),
          db.counterRecords.count(),
          db.dayGroupSettlements.count(),
          db.machineRankings.count(),
        ]);
      return { halls, machines, members, sessions, counters, settlements, rankings };
    }, []) ?? {
      halls: 0,
      machines: 0,
      members: 0,
      sessions: 0,
      counters: 0,
      settlements: 0,
      rankings: 0,
    };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    sourceLabel: string;
  } | null>(null);
  const [importMode, setImportMode] = useState<'overwrite' | 'merge'>('merge');
  const [importing, setImporting] = useState(false);
  const [reminderDays, setReminderDaysState] = useState(() => getBackupReminderDays());
  const [lastBackupAt, setLastBackupAt] = useState(() => getLastBackupAt());

  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleExport = async () => {
    try {
      const payload = await exportBackupPayload();
      downloadBackupJson(payload);
      setLastBackupAt(getLastBackupAt());
      onNotify('バックアップJSONを書き出しました');
    } catch {
      onNotify('バックアップJSONの書き出しに失敗しました', 'error');
    }
  };

  const handleShareExport = async () => {
    try {
      const payload = await exportBackupPayload();
      const shared = await shareBackupJson(payload);
      if (shared) {
        setLastBackupAt(getLastBackupAt());
        onNotify('バックアップを共有保存しました');
      } else {
        downloadBackupJson(payload);
        setLastBackupAt(getLastBackupAt());
        onNotify('バックアップJSONをダウンロードしました');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('共有に失敗しました。通常の書き出しをお試しください', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadSessionsCsv();
      onNotify('実戦データCSVを書き出しました');
    } catch {
      onNotify('CSVの書き出しに失敗しました', 'error');
    }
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
      setImportMode('merge');
      setPendingImport({ payload: result.payload, sourceLabel: file.name });
    } catch {
      onNotify('ファイルの読み込みに失敗しました', 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      if (importMode === 'overwrite') {
        await importBackupPayload(pendingImport.payload);
        await dedupePresetsAndNormalize();
        scheduleAutoRepoSync();
        onNotify('バックアップを上書き復元しました');
      } else {
        const res = await mergeBackupPayload(pendingImport.payload);
        await dedupePresetsAndNormalize();
        scheduleAutoRepoSync();
        onNotify(
          `追記マージ完了（新規 ${res.addedSessions}件 / 更新 ${res.updatedSessions}件）`
        );
      }
      setPendingImport(null);
    } catch {
      onNotify('復元の保存中にエラーが発生しました', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleReminderChange = (days: number) => {
    setReminderDaysState(days);
    setBackupReminderDays(days);
    onNotify(days === 0 ? 'リマインド通知をOFFにしました' : `${days}日ごとにリマインドします`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="バックアップ・書き出し"
        subtitle={
          lastBackupAt
            ? `最終保存 ${new Date(lastBackupAt).toLocaleDateString('ja-JP')}`
            : '手動バックアップ未保存'
        }
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* 端末内の保存件数 */}
          <section>
            <h2 className={`text-[12.5px] font-medium text-pewter ${isRefined ? 'px-2' : ''}`}>
              端末内の保存件数
            </h2>
            <div
              className={`mt-2 grid grid-cols-3 gap-px overflow-hidden bg-hairline ${
                isRefined
                  ? 'rounded-[18px] shadow-[var(--ios-card-shadow)]'
                  : 'rounded-[8px] border border-hairline'
              }`}
            >
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">実戦記録</div>
                <div className="mt-0.5 font-num text-[20px] font-semibold text-chalk">
                  {counts.sessions}
                </div>
              </div>
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">ノリ精算</div>
                <div className="mt-0.5 font-num text-[20px] font-semibold text-brass">
                  {counts.settlements}
                </div>
              </div>
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">判別ログ</div>
                <div className="mt-0.5 font-num text-[20px] font-semibold text-chalk">
                  {counts.counters}
                </div>
              </div>
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">登録店舗</div>
                <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                  {counts.halls}
                </div>
              </div>
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">登録機種</div>
                <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                  {counts.machines}
                </div>
              </div>
              <div className="bg-panel px-3 py-2.5">
                <div className="text-[10px] text-pewter">メンバー</div>
                <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                  {counts.members}
                </div>
              </div>
            </div>
          </section>

          {/* ローカルファイル エクスポート / インポート */}
          <section>
            <h2 className={`text-[12.5px] font-medium text-pewter ${isRefined ? 'px-2' : ''}`}>
              ローカルバックアップ / CSV
            </h2>
            <div
              className={
                isRefined
                  ? 'mt-2 divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]'
                  : 'mt-2 space-y-2'
              }
            >
              <button
                type="button"
                onClick={handleExport}
                className={
                  isRefined
                    ? 'flex w-full items-center justify-between px-4 py-3 text-left active:bg-panel-raised'
                    : 'flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised'
                }
              >
                <div className="flex items-center gap-3">
                  <Download className="h-4 w-4 text-brass" />
                  <div>
                    <div className="text-[14px] font-medium text-chalk">JSONを書き出す</div>
                    <div className="text-[11px] text-pewter">
                      全実戦・ノリ精算・店舗・機種・判別ログを保存
                    </div>
                  </div>
                </div>
              </button>

              {canWebShare && (
                <button
                  type="button"
                  onClick={handleShareExport}
                  className={
                    isRefined
                      ? 'flex w-full items-center justify-between px-4 py-3 text-left active:bg-panel-raised'
                      : 'flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised'
                  }
                >
                  <div className="flex items-center gap-3">
                    <Share2 className="h-4 w-4 text-jade" />
                    <div>
                      <div className="text-[14px] font-medium text-chalk">
                        スマホ共有で保存（iCloud / Drive等）
                      </div>
                      <div className="text-[11px] text-pewter">
                        iOS共有シートからファイルアプリへ直接保存
                      </div>
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={
                  isRefined
                    ? 'flex w-full items-center justify-between px-4 py-3 text-left active:bg-panel-raised'
                    : 'flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised'
                }
              >
                <div className="flex items-center gap-3">
                  <Upload className="h-4 w-4 text-chalk" />
                  <div>
                    <div className="text-[14px] font-medium text-chalk">JSONを読み込む</div>
                    <div className="text-[11px] text-pewter">上書き復元または追記マージを選択可能</div>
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

              <button
                type="button"
                onClick={handleExportCsv}
                className={
                  isRefined
                    ? 'flex w-full items-center justify-between px-4 py-3 text-left active:bg-panel-raised'
                    : 'flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised'
                }
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-4 w-4 text-pewter" />
                  <div>
                    <div className="text-[14px] font-medium text-chalk">CSV形式で書き出す</div>
                    <div className="text-[11px] text-pewter">Excel / スプレッドシート閲覧用</div>
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* バックアップリマインド設定 */}
          <section
            className={
              isRefined
                ? 'rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)]'
                : 'rounded-[8px] border border-hairline bg-panel p-3.5'
            }
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-chalk">
                <Bell className="h-4 w-4 text-brass" />
                <span>バックアップ経過リマインド</span>
              </div>
              <div className="flex gap-1">
                {[7, 14, 30, 0].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleReminderChange(d)}
                    className={`rounded-[5px] border px-2 py-1 font-num text-[11px] font-semibold ${
                      reminderDays === d
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-pewter'
                    }`}
                  >
                    {d === 0 ? 'OFF' : `${d}日`}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 復元・マージ確認シート */}
      <BottomSheet
        open={pendingImport !== null}
        onClose={() => {
          if (!importing) setPendingImport(null);
        }}
        title="バックアップを取り込みますか？"
        subtitle={pendingImport?.sourceLabel}
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={importing}
              onClick={() => setPendingImport(null)}
              className="h-12 flex-1 rounded-[8px] border border-hairline bg-panel text-[14px] font-medium text-chalk disabled:opacity-50"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={handleConfirmImport}
              className="h-12 flex-[1.4] rounded-[8px] bg-brass text-[14px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {importing
                ? '反映中…'
                : importMode === 'overwrite'
                  ? '上書きして復元'
                  : '追記マージする'}
            </button>
          </div>
        }
      >
        {pendingImport && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode('overwrite')}
                className={`h-10 rounded-[7px] border text-[12px] font-semibold ${
                  importMode === 'overwrite'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                すべて上書き復元
              </button>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`h-10 rounded-[7px] border text-[12px] font-semibold ${
                  importMode === 'merge'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                追記マージ（既存保持）
              </button>
            </div>

            {importMode === 'overwrite' ? (
              <div className="flex items-start gap-2.5 rounded-[8px] border border-crimson/40 bg-crimson/10 p-3 text-[12px] text-chalk">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                <p>
                  現在の端末内データはすべて置き換わります。残したいデータがある場合は「追記マージ」を選んでください。
                </p>
              </div>
            ) : (
              <div className="rounded-[8px] border border-brass/35 bg-brass/10 p-3 text-[12px] text-chalk">
                現在の端末データを消さずに、未登録の記録を追加・更新日時が新しい記録を取り込みます。
              </div>
            )}

            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">書き出し日時</span>
                <span className="font-num text-chalk">
                  {new Date(pendingImport.payload.exportedAt).toLocaleString('ja-JP')}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">実戦記録</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.sessions.length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">ノリ打ち精算</span>
                <span className="font-num text-chalk">
                  {(pendingImport.payload.data.dayGroupSettlements ?? []).length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">店舗 / 機種 / メンバー</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.halls.length} /{' '}
                  {(pendingImport.payload.data.machines ?? []).length} /{' '}
                  {(pendingImport.payload.data.members ?? []).length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">判別ログ / マイランキング</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.counterRecords.length} /{' '}
                  {(pendingImport.payload.data.machineRankings ?? []).length}件
                </span>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
