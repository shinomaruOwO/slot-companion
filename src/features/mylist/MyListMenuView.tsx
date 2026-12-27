import type { RefObject } from 'react';
import {
  Camera,
  ChevronRight,
  Cpu,
  FileText,
  GitBranch,
  HardDrive,
  Images,
  Smartphone,
  Store,
  Trophy,
  Users,
} from 'lucide-react';
import { LATEST_CHANGELOG_TITLE, LATEST_CHANGELOG_VERSION } from '../../data/changelogMeta';
import { getLastBackupAt } from '../../db/backup';
import { isStandalonePwa } from '../../db/uiPrefs';
import {
  MyPageHeader,
  MyPageQuickCard,
  resolveSyncStatusSummary,
  useMyPageControlActions,
  type DirectSettingSubPage,
} from './MyPageControlHub';

export type MyListMenuTarget =
  | 'events'
  | 'profile'
  | 'halls'
  | 'machines'
  | 'members'
  | 'ranking';

interface MyListMenuViewProps {
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
  hallCount: number;
  unlinkedHallCount: number;
  machineCount: number;
  pendingCatalogUpdateCount: number;
  catalogSyncing?: boolean;
  onOneTapCatalogSync?: () => void;
  unlinkedMachineCount: number;
  memberCount: number;
  photoCount?: number;
  sessionCount?: number;
  appUpdateAvailable?: boolean;
  bgSyncing?: boolean;
  settingsHasError?: boolean;
  hasUnreadChangelog?: boolean;
  onOpenSubPage: (target: MyListMenuTarget) => void;
  onOpenPhotoAlbum?: () => void;
  onOpenSettingSubPage?: (subPage: DirectSettingSubPage) => void;
  onOpenSettings?: () => void;
  onSyncErrorChange?: (hasError: boolean) => void;
  onNotify: (
    text: string,
    tone?: 'neutral' | 'error',
    action?: { label: string; onClick: () => void }
  ) => void;
}

const ROW_BUTTON_CLASS =
  'flex w-full min-h-[56px] items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised';

export function MyListMenuView({
  scrollContainerRef,
  hallCount,
  unlinkedHallCount,
  machineCount,
  pendingCatalogUpdateCount,
  catalogSyncing = false,
  onOneTapCatalogSync,
  unlinkedMachineCount,
  memberCount,
  photoCount = 0,
  sessionCount = 0,
  appUpdateAvailable = false,
  bgSyncing = false,
  settingsHasError = false,
  hasUnreadChangelog = false,
  onOpenSubPage,
  onOpenPhotoAlbum,
  onOpenSettingSubPage,
  onOpenSettings,
  onSyncErrorChange,
  onNotify,
}: MyListMenuViewProps) {
  const openSetting = (subPage: DirectSettingSubPage) => {
    if (onOpenSettingSubPage) {
      onOpenSettingSubPage(subPage);
      return;
    }
    onOpenSettings?.();
  };

  const control = useMyPageControlActions({
    appUpdateAvailable,
    onOpenSettingSubPage: openSetting,
    onSyncErrorChange,
    onNotify,
  });

  const isSyncingNow = control.manualSyncing || bgSyncing;
  const effectiveSyncError = settingsHasError || Boolean(control.syncConfig.lastError);
  const syncSummary = resolveSyncStatusSummary(control.syncConfig, {
    syncing: isSyncingNow,
    online: control.isOnline,
  });
  const isStandalone = isStandalonePwa();
  const lastBackupAt = getLastBackupAt();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MyPageHeader
        appUpdateAvailable={appUpdateAvailable}
        hasUnreadChangelog={hasUnreadChangelog}
        syncHasError={effectiveSyncError}
        syncing={isSyncingNow}
        checkingUpdate={control.checkingUpdate}
        onQuickSync={() => void control.handleQuickSync()}
        onQuickUpdate={() => void control.handleQuickUpdate()}
        onOpenChangelog={() => openSetting('changelog')}
      />

      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 py-3 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* プロフィール・同期安心ステータス・外観テーマ切替 */}
          <MyPageQuickCard
            syncConfig={control.syncConfig}
            syncing={isSyncingNow}
            isOnline={control.isOnline}
            pendingCatalogUpdateCount={pendingCatalogUpdateCount}
            catalogSyncing={catalogSyncing}
            onOneTapCatalogSync={onOneTapCatalogSync}
            onOpenProfile={() => onOpenSubPage('profile')}
            onOpenSync={() => openSetting('sync')}
            onNotify={onNotify}
          />

          {/* セクション1：マイデータ管理 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">マイデータ管理</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => onOpenSubPage('halls')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Store className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイ店舗</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      特定日・貯メダル・攻略メモ
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {unlinkedHallCount > 0 && (
                    <span
                      className="rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                      style={{
                        color: 'var(--warn-text)',
                        borderColor: 'var(--warn-border)',
                        backgroundColor: 'var(--warn-bg)',
                      }}
                    >
                      未連携 {unlinkedHallCount}
                    </span>
                  )}
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {hallCount}店舗
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('machines')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                    <Cpu className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイ機種</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      小役カウンター・解析リンク
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {pendingCatalogUpdateCount > 0 ? (
                    <span className="rounded-[4px] bg-jade/14 px-1.5 py-0.5 font-num text-[10px] font-bold text-jade">
                      更新 {pendingCatalogUpdateCount}
                    </span>
                  ) : unlinkedMachineCount > 0 ? (
                    <span
                      className="rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                      style={{
                        color: 'var(--warn-text)',
                        borderColor: 'var(--warn-border)',
                        backgroundColor: 'var(--warn-bg)',
                      }}
                    >
                      未連携 {unlinkedMachineCount}
                    </span>
                  ) : null}
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {machineCount}機種
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('members')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">ノリ打ちメンバー</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      精算・相性分析の登録メンバー
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {memberCount}名
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>
            </div>
          </section>

          {/* セクション2：コレクション */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">コレクション</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              {onOpenPhotoAlbum && (
                <button
                  type="button"
                  onClick={onOpenPhotoAlbum}
                  className={ROW_BUTTON_CLASS}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                      <Images className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-chalk">思い出ギャラリー</div>
                      <div className="mt-0.5 truncate text-[11px] text-pewter">
                        確定画面・実戦写真のアルバム
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-num text-[12.5px] font-semibold text-pewter">
                      {photoCount}枚
                    </span>
                    <ChevronRight className="h-4 w-4 text-pewter" />
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenSubPage('ranking')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian"
                    style={{ color: 'var(--tag-over6-accent)' }}
                  >
                    <Trophy className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイランキング</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      総合TOP10・年代別TOP5＆シェア
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className="font-num text-[12px] font-bold"
                    style={{ color: 'var(--tag-over6-accent)' }}
                  >
                    TOP10
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>
            </div>
          </section>

          {/* セクション3：データ保全・アプリ設定（1階層フラット直通） */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">データ保全・アプリ設定</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => openSetting('sync')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <GitBranch className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">GitHub クラウド同期</div>
                    <div
                      className={`mt-0.5 truncate text-[11px] ${
                        syncSummary.tone === 'error' ? 'font-semibold text-crimson' : 'text-pewter'
                      }`}
                    >
                      {syncSummary.label}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => openSetting('backup')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                    <HardDrive className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      バックアップ・書き出し
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      実戦 {sessionCount}件・
                      {lastBackupAt
                        ? `最終保存 ${new Date(lastBackupAt).toLocaleDateString('ja-JP')}`
                        : 'JSON / CSV / 復元'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => openSetting('display')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-brass">
                    <Smartphone className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chalk">表示・動作設定</span>
                      {isStandalone && (
                        <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                          PWA
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      解析リンク・お知らせ・上部余白・更新
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => openSetting('storage')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Camera className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      ストレージ・実戦写真
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      実戦写真 {photoCount}枚・端末容量と診断ログ
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => openSetting('changelog')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-brass">
                    <FileText className="h-4.5 w-4.5" />
                    {hasUnreadChangelog && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-brass ring-2 ring-panel"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chalk">
                        更新履歴（パッチノート）
                      </span>
                      <span className="rounded-[4px] bg-brass/12 px-1.5 py-0.5 font-num text-[10px] font-semibold text-brass">
                        {LATEST_CHANGELOG_VERSION}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      {LATEST_CHANGELOG_TITLE}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>

          <div className="pt-1 text-center font-num text-[11px] text-pewter/65">
            スロログ {__APP_VERSION__}（更新 {__APP_BUILD_TIME__}）
          </div>
        </div>
      </div>
    </div>
  );
}
