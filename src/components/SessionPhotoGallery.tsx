import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Check,
  ImageOff,
  Layers,
  Loader2,
  Pencil,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { loadRepoSyncConfig } from '../db/cloudSyncState';
import {
  addSessionPhotos,
  deleteMediaAsset,
  MAX_SESSION_PHOTOS,
  updateMediaAssetLabel,
} from '../db/repositories/mediaAssets';
import type { MediaAssetRecord } from '../db/types';
import { useMediaAssetUrl, useSessionPhotos } from '../hooks/useMediaBlobUrl';
import { ImageLightboxModal } from './ImageLightboxModal';
import { MediaAssetImage } from './MediaAssetImage';

export const PHOTO_LABEL_PRESETS = [
  '確定画面',
  'トロフィー・プレート',
  'AT終了画面',
  '獲得枚数表示',
  'ボーナス終了画面',
  '示唆演出',
  '特化ゾーン',
  '上乗せ',
  '完走・エンディング',
  'スランプグラフ',
  '履歴・データ',
  '台番・抽選',
  'レシート',
  '思い出',
  'その他',
] as const;

interface PhotoCardProps {
  item: MediaAssetRecord;
  editing: boolean;
  onOpen: () => void;
  onEditLabel: () => void;
  onDelete: () => void;
}

function SessionPhotoCard({ item, editing, onOpen, onEditLabel, onDelete }: PhotoCardProps) {
  const { url, status, retry, reportRenderError } = useMediaAssetUrl(item);

  return (
    <div
      className={`overflow-hidden rounded-[8px] border bg-obsidian transition-colors ${
        editing ? 'border-brass ring-1 ring-brass/50' : 'border-hairline'
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-panel">
        <button
          type="button"
          onClick={status === 'error' ? retry : onOpen}
          className="relative block h-full w-full active:opacity-85"
          aria-label={status === 'error' ? '写真を再取得する' : item.label || '実戦写真'}
        >
          {url ? (
            <MediaAssetImage
              src={url}
              alt={item.label || '実戦写真'}
              onError={reportRenderError}
              className="h-full w-full object-cover"
            />
          ) : status === 'error' ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center text-[10px] text-pewter">
              <RefreshCw className="h-4 w-4 text-brass" />
              <span>再試行</span>
            </div>
          ) : status === 'empty' ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center text-[10px] text-pewter">
              <ImageOff className="h-4 w-4 text-pewter/75" />
              <span>データなし</span>
            </div>
          ) : (
            <div className="skeleton-shimmer flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass/80" />
              <span>取得中...</span>
            </div>
          )}
        </button>
      </div>

      <div className="flex items-center border-t border-hairline">
        <button
          type="button"
          onClick={onEditLabel}
          aria-label={`「${item.label || '実戦写真'}」のタグを選択・編集`}
          className="flex h-9 min-w-0 flex-1 items-center gap-1 px-2 text-left text-[11px] font-medium text-chalk active:bg-panel"
        >
          <span className="min-w-0 flex-1 truncate">{item.label || '実戦写真'}</span>
          <Pencil className="h-3 w-3 shrink-0 text-pewter" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="写真を削除"
          className="flex h-9 w-9 shrink-0 items-center justify-center border-l border-hairline/70 text-pewter hover:text-crimson active:bg-panel"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function PhotoTagPreviewThumb({
  item,
  size = 'md',
}: {
  item: MediaAssetRecord;
  size?: 'sm' | 'md';
}) {
  const { url, status, reportRenderError } = useMediaAssetUrl(item);
  const sizeClass = size === 'sm' ? 'h-9 w-12' : 'aspect-[4/3] w-20';

  if (!url) {
    if (status === 'loading') {
      return (
        <div
          className={`skeleton-shimmer flex shrink-0 items-center justify-center rounded-[6px] border border-hairline text-[10px] text-pewter ${sizeClass}`}
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-brass/80" />
        </div>
      );
    }
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter/70 ${sizeClass}`}
      >
        <ImageOff className="h-3.5 w-3.5" />
      </div>
    );
  }
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[6px] border border-hairline bg-obsidian ${sizeClass}`}
    >
      <MediaAssetImage
        src={url}
        alt={item.label || '実戦写真'}
        onError={reportRenderError}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

interface SessionPhotoGalleryProps {
  sessionId: string;
  compact?: boolean;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 実戦記録の写真添付ギャラリー（確定画面・AT終了画面・スランプグラフなど）
 * - GitHub写真同期ON時はメタデータと media/ フォルダの画像を差分同期する
 * - 二重BottomSheetを避けるため、タグ選択はギャラリー内にインライン展開する
 * - 複数枚追加時はサムネイル切替で「1枚ずつ連続ワンタップ」と「まとめて一括設定」の両方に対応
 */
export function SessionPhotoGallery({
  sessionId,
  compact = false,
  onNotify,
}: SessionPhotoGalleryProps) {
  const photos = useSessionPhotos(sessionId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tagPanelRef = useRef<HTMLElement | null>(null);
  const syncConfig = loadRepoSyncConfig();
  const isPhotoSyncActive = Boolean(
    syncConfig.enabled && syncConfig.syncPhotos && syncConfig.repo.trim() && syncConfig.token.trim()
  );

  const [busy, setBusy] = useState(false);
  const [savingTag, setSavingTag] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [tagTargetIds, setTagTargetIds] = useState<string[]>([]);
  const [activeTagSelection, setActiveTagSelection] = useState<string | 'all'>('all');
  const [tagPanelScrollNonce, setTagPanelScrollNonce] = useState(0);
  const [taggedInSession, setTaggedInSession] = useState<Record<string, string>>({});
  const [customTagInput, setCustomTagInput] = useState('');

  const photoById = new Map(photos.map((p) => [p.id, p] as const));
  const liveTagTargets = tagTargetIds
    .map((id) => photoById.get(id))
    .filter((p): p is MediaAssetRecord => Boolean(p));

  const tagPanelOpen = liveTagTargets.length > 0;
  const isBatchMode = liveTagTargets.length > 1 && activeTagSelection === 'all';
  const activeSinglePhoto = !isBatchMode
    ? liveTagTargets.find((p) => p.id === activeTagSelection) ?? liveTagTargets[0]
    : undefined;
  const activeSingleLabel = activeSinglePhoto?.label ?? '';
  const activeSingleIndex = activeSinglePhoto
    ? liveTagTargets.findIndex((p) => p.id === activeSinglePhoto.id)
    : -1;

  useEffect(() => {
    if (!tagPanelOpen || tagPanelScrollNonce === 0) return;
    const frame = window.requestAnimationFrame(() => {
      tagPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tagPanelOpen, tagPanelScrollNonce]);

  const syncCustomInputForLabel = (label: string) => {
    setCustomTagInput(
      label &&
        label !== '実戦写真' &&
        !PHOTO_LABEL_PRESETS.includes(label as (typeof PHOTO_LABEL_PRESETS)[number])
        ? label
        : ''
    );
  };

  const openTagPanel = (ids: string[], initialLabel = '') => {
    if (ids.length === 0) return;
    setTagTargetIds(ids);
    setTaggedInSession({});
    setActiveTagSelection(ids[0] ?? 'all');
    syncCustomInputForLabel(ids.length === 1 ? initialLabel : '');
    setTagPanelScrollNonce((n) => n + 1);
  };

  const closeTagPanel = () => {
    setTagTargetIds([]);
    setActiveTagSelection('all');
    setTaggedInSession({});
    setCustomTagInput('');
  };

  const selectTagTarget = (next: string | 'all') => {
    setActiveTagSelection(next);
    if (next === 'all') {
      setCustomTagInput('');
    } else {
      const target = photoById.get(next);
      syncCustomInputForLabel(target?.label ?? '');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const files = inputEl.files ? Array.from(inputEl.files) : [];
    if (files.length === 0) {
      inputEl.value = '';
      return;
    }

    setBusy(true);
    try {
      const res = await addSessionPhotos(sessionId, files, '実戦写真');
      const notices: string[] = [];
      if (res.skippedCount > 0) {
        notices.push(`上限${MAX_SESSION_PHOTOS}枚のため${res.skippedCount}枚スキップ`);
      }
      if (res.failedCount > 0) {
        notices.push(`${res.failedCount}枚は読み込み失敗`);
      }
      if (res.added.length > 0) {
        onNotify?.(
          notices.length > 0
            ? `写真を${res.added.length}枚追加しました（${notices.join('・')}）`
            : `写真を${res.added.length}枚追加しました`
        );
        openTagPanel(
          res.added.map((item) => item.id),
          ''
        );
      } else {
        onNotify?.(res.lastError ?? '写真を追加できませんでした', 'error');
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : '写真の保存に失敗しました',
        'error'
      );
    } finally {
      inputEl.value = '';
      setBusy(false);
    }
  };

  const handleApplyTag = async (label: string) => {
    if (savingTag) return;
    const nextLabel = label.trim() || '実戦写真';
    const targetIds = isBatchMode
      ? liveTagTargets.map((p) => p.id)
      : activeSinglePhoto
        ? [activeSinglePhoto.id]
        : [];
    if (targetIds.length === 0) return;

    setSavingTag(true);
    try {
      await Promise.all(targetIds.map((id) => updateMediaAssetLabel(id, nextLabel)));

      if (isBatchMode || liveTagTargets.length <= 1) {
        closeTagPanel();
        onNotify?.(
          targetIds.length > 1
            ? `${targetIds.length}枚のタグを「${nextLabel}」に設定しました`
            : `タグを「${nextLabel}」に設定しました`
        );
        return;
      }

      // 複数枚追加時の1枚ずつ連続モード：次の未設定写真へ自動送り、全枚数完了で閉じる
      const currentId = targetIds[0];
      const nextTagged = currentId
        ? { ...taggedInSession, [currentId]: nextLabel }
        : taggedInSession;
      setTaggedInSession(nextTagged);

      const orderedIds = liveTagTargets.map((p) => p.id);
      const currentIdx = currentId ? orderedIds.indexOf(currentId) : -1;
      const nextUntaggedAfter = orderedIds
        .slice(currentIdx + 1)
        .find((id) => !(id in nextTagged));
      const nextUntaggedBefore = orderedIds
        .slice(0, Math.max(0, currentIdx))
        .find((id) => !(id in nextTagged));
      const nextTargetId = nextUntaggedAfter ?? nextUntaggedBefore;

      if (nextTargetId) {
        setActiveTagSelection(nextTargetId);
        const nextPhoto = photoById.get(nextTargetId);
        syncCustomInputForLabel(nextPhoto?.label ?? '');
        onNotify?.(
          `${currentIdx + 1}/${orderedIds.length}枚目を「${nextLabel}」に設定しました`
        );
      } else {
        closeTagPanel();
        onNotify?.(`${orderedIds.length}枚のタグ設定が完了しました`);
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error ? `タグの保存に失敗しました: ${err.message}` : 'タグの保存に失敗しました',
        'error'
      );
    } finally {
      setSavingTag(false);
    }
  };

  const handleUpdateTagFromLightbox = async (item: MediaAssetRecord, nextLabel: string) => {
    try {
      await updateMediaAssetLabel(item.id, nextLabel);
      onNotify?.(`タグを「${nextLabel}」に変更しました`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? `タグの変更に失敗しました: ${err.message}` : 'タグの変更に失敗しました',
        'error'
      );
      throw err;
    }
  };

  const handleDelete = async (id: string) => {
    if (tagTargetIds.includes(id)) {
      const nextIds = tagTargetIds.filter((tid) => tid !== id);
      if (nextIds.length === 0) {
        closeTagPanel();
      } else {
        setTagTargetIds(nextIds);
        if (activeTagSelection === id) {
          setActiveTagSelection(nextIds[0] ?? 'all');
        }
      }
    }
    await deleteMediaAsset(id);
    onNotify?.('写真を削除しました');
  };

  return (
    <section
      className={`space-y-2.5 rounded-[10px] border border-hairline bg-panel ${
        compact ? 'p-3' : 'p-3.5'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
          <Camera className="h-4 w-4 text-brass" />
          <span>実戦写真・メモ画像</span>
          <span className="font-num text-[11px] font-normal text-pewter">
            {photos.length}/{MAX_SESSION_PHOTOS}
          </span>
        </div>

        <button
          type="button"
          disabled={busy || photos.length >= MAX_SESSION_PHOTOS}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          <span>{busy ? '追加中...' : '写真を追加'}</span>
        </button>
      </div>

      {photos.length > 0 ? (
        <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {photos.map((item, idx) => (
            <SessionPhotoCard
              key={item.id}
              item={item}
              editing={
                tagPanelOpen &&
                (isBatchMode ? liveTagTargets.some((t) => t.id === item.id) : activeSinglePhoto?.id === item.id)
              }
              onOpen={() => setLightboxIndex(idx)}
              onEditLabel={() => openTagPanel([item.id], item.label)}
              onDelete={() => void handleDelete(item.id)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-[8px] border border-dashed border-hairline bg-obsidian/60 px-3 py-3 text-center text-[11.5px] text-pewter">
          確定画面・AT終了画面・獲得枚数表示・特化ゾーンなどを残せます
        </div>
      )}

      {/* インラインタグ選択パネル（写真グリッド直下に配置＋開いた際に自動スクロール表示） */}
      {tagPanelOpen && (
        <section
          ref={tagPanelRef}
          aria-label="写真のタグを選択"
          className="scroll-mt-4 space-y-3 rounded-[10px] border border-brass/55 bg-obsidian p-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {activeSinglePhoto && <PhotoTagPreviewThumb item={activeSinglePhoto} />}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>
                    {isBatchMode
                      ? `${liveTagTargets.length}枚にまとめてタグを設定`
                      : liveTagTargets.length > 1
                        ? `写真 ${activeSingleIndex + 1} / ${liveTagTargets.length} のタグを選択`
                        : '写真のタグを選択'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-pewter">
                  {isBatchMode
                    ? 'タップしたタグをすべての写真へ一括適用します'
                    : liveTagTargets.length > 1
                      ? '選ぶと自動で次の写真へ進みます（一括設定も可）'
                      : 'タップするだけでタグが付きます'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeTagPanel}
              aria-label="タグ選択を閉じる"
              className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:text-chalk"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 複数枚追加時の切替ストリップ（1枚ずつ選択 / まとめて選択） */}
          {liveTagTargets.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {liveTagTargets.map((target, idx) => {
                const selected = !isBatchMode && activeSinglePhoto?.id === target.id;
                const doneLabel = taggedInSession[target.id];
                return (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => selectTagTarget(target.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-[8px] border p-1 pr-2 text-left transition-colors ${
                      selected
                        ? 'border-brass bg-brass/16 text-chalk'
                        : 'border-hairline bg-panel text-pewter active:border-brass/60'
                    }`}
                  >
                    <PhotoTagPreviewThumb item={target} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-num text-[10.5px] font-bold">
                        <span>#{idx + 1}</span>
                        {doneLabel && <Check className="h-3 w-3 text-jade" />}
                      </div>
                      <div className="max-w-[68px] truncate text-[10px]">
                        {doneLabel ?? (target.label !== '実戦写真' ? target.label : '未設定')}
                      </div>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => selectTagTarget('all')}
                className={`flex h-[46px] shrink-0 items-center gap-1.5 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  isBatchMode
                    ? 'border-brass bg-brass/18 text-brass'
                    : 'border-hairline bg-panel text-pewter active:border-brass/60 active:text-chalk'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>まとめて({liveTagTargets.length}枚)</span>
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {PHOTO_LABEL_PRESETS.map((preset) => {
              const active = !isBatchMode && activeSingleLabel === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={savingTag}
                  onClick={() => void handleApplyTag(preset)}
                  className={`h-9 rounded-[7px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'border-brass bg-brass/18 text-brass'
                      : 'border-hairline bg-panel text-chalk active:border-brass active:text-brass'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 border-t border-hairline/70 pt-2.5">
            <input
              id={`custom-photo-tag-input-${sessionId}`}
              type="text"
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customTagInput.trim() && !savingTag) {
                  void handleApplyTag(customTagInput);
                }
              }}
              aria-label="自由入力でタグを付ける"
              placeholder="自由入力（例: 虹トロフィー）"
              className="h-10 min-w-0 flex-1 rounded-[7px] border border-control-border bg-panel px-3 text-[13px] text-chalk focus:border-brass focus:outline-none"
            />
            <button
              type="button"
              disabled={!customTagInput.trim() || savingTag}
              onClick={() => void handleApplyTag(customTagInput)}
              className="h-10 shrink-0 rounded-[7px] bg-brass px-3.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-40"
            >
              {savingTag ? '保存中' : '保存'}
            </button>
          </div>
        </section>
      )}

      <p className="text-[10.5px] leading-relaxed text-pewter/80">
        {isPhotoSyncActive
          ? '※写真はGitHubクラウド同期の対象です（シェア画像には含まれません）。'
          : '※現在は端末内のみに保存されます。設定の「GitHub クラウド同期」で写真同期を有効にできます。'}
      </p>

      <ImageLightboxModal
        items={photos}
        initialIndex={lightboxIndex ?? 0}
        open={lightboxIndex !== null}
        onClose={() => setLightboxIndex(null)}
        onUpdateLabel={handleUpdateTagFromLightbox}
        labelPresets={PHOTO_LABEL_PRESETS}
      />
    </section>
  );
}
