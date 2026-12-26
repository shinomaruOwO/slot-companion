import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, ImageOff, Loader2, Pencil, RefreshCw, Tag, Trash2, X } from 'lucide-react';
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
  onOpen: () => void;
  onEditLabel: () => void;
  onDelete: () => void;
}

function SessionPhotoCard({ item, onOpen, onEditLabel, onDelete }: PhotoCardProps) {
  const { url, status, retry, reportRenderError } = useMediaAssetUrl(item);

  return (
    <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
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

      <div className="flex items-center justify-between gap-1 border-t border-hairline px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-chalk">
          {item.label || '実戦写真'}
        </span>
        <button
          type="button"
          onClick={onEditLabel}
          aria-label="タグを選択・編集"
          className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-pewter hover:text-brass active:bg-panel"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="写真を削除"
          className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-pewter hover:text-crimson active:bg-panel"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function PhotoTagPreviewThumb({ item }: { item: MediaAssetRecord }) {
  const { url, status, reportRenderError } = useMediaAssetUrl(item);

  if (!url) {
    if (status === 'loading') {
      return (
        <div className="skeleton-shimmer flex aspect-[4/3] w-20 shrink-0 items-center justify-center rounded-[6px] border border-hairline text-[10px] text-pewter">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-brass/80" />
        </div>
      );
    }
    return null;
  }
  return (
    <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-[6px] border border-hairline bg-obsidian">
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
 * GitHub写真同期ON時はメタデータと media/ フォルダの画像を差分同期する
 * 二重BottomSheetを避けるため、タグ選択はギャラリー内にインライン展開する
 */
export function SessionPhotoGallery({
  sessionId,
  compact = false,
  onNotify,
}: SessionPhotoGalleryProps) {
  const photos = useSessionPhotos(sessionId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const syncConfig = loadRepoSyncConfig();
  const isPhotoSyncActive = Boolean(
    syncConfig.enabled && syncConfig.syncPhotos && syncConfig.repo.trim() && syncConfig.token.trim()
  );

  const [busy, setBusy] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [tagTargetIds, setTagTargetIds] = useState<string[]>([]);
  const [currentSingleLabel, setCurrentSingleLabel] = useState('');
  const [customTagInput, setCustomTagInput] = useState('');

  const tagPanelOpen = tagTargetIds.length > 0;
  const singleTargetPhoto =
    tagTargetIds.length === 1 ? photos.find((p) => p.id === tagTargetIds[0]) : undefined;

  const openTagPanel = (ids: string[], initialLabel = '') => {
    setTagTargetIds(ids);
    setCurrentSingleLabel(initialLabel);
    setCustomTagInput(
      initialLabel &&
        initialLabel !== '実戦写真' &&
        !PHOTO_LABEL_PRESETS.includes(initialLabel as (typeof PHOTO_LABEL_PRESETS)[number])
        ? initialLabel
        : ''
    );
  };

  const closeTagPanel = () => {
    setTagTargetIds([]);
    setCurrentSingleLabel('');
    setCustomTagInput('');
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
    const nextLabel = label.trim() || '実戦写真';
    const ids = [...tagTargetIds];
    if (ids.length === 0) return;
    closeTagPanel();
    await Promise.all(ids.map((id) => updateMediaAssetLabel(id, nextLabel)));
    onNotify?.(
      ids.length > 1
        ? `${ids.length}枚のタグを「${nextLabel}」に設定しました`
        : `タグを「${nextLabel}」に設定しました`
    );
  };

  const handleUpdateTagFromLightbox = async (item: MediaAssetRecord, nextLabel: string) => {
    await updateMediaAssetLabel(item.id, nextLabel);
    onNotify?.(`タグを「${nextLabel}」に変更しました`);
  };

  const handleDelete = async (id: string) => {
    if (tagTargetIds.includes(id)) {
      const nextIds = tagTargetIds.filter((tid) => tid !== id);
      if (nextIds.length === 0) closeTagPanel();
      else setTagTargetIds(nextIds);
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

      {/* インラインタグ選択パネル（親BottomSheetとの二重シート衝突を防止） */}
      {tagPanelOpen && (
        <section
          aria-label="写真のタグを選択"
          className="space-y-3 rounded-[10px] border border-brass/45 bg-obsidian p-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {singleTargetPhoto && <PhotoTagPreviewThumb item={singleTargetPhoto} />}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>写真のタグを選択</span>
                </div>
                <p className="mt-0.5 text-[11px] text-pewter">
                  {tagTargetIds.length > 1
                    ? `追加した ${tagTargetIds.length} 枚にまとめてタグを付けます`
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

          <div className="flex flex-wrap gap-1.5">
            {PHOTO_LABEL_PRESETS.map((preset) => {
              const active = currentSingleLabel === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void handleApplyTag(preset)}
                  className={`h-9 rounded-[7px] border px-2.5 text-[12px] font-semibold transition-colors ${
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
                if (e.key === 'Enter' && customTagInput.trim()) {
                  void handleApplyTag(customTagInput);
                }
              }}
              aria-label="自由入力でタグを付ける"
              placeholder="自由入力（例: 虹トロフィー）"
              className="h-10 min-w-0 flex-1 rounded-[7px] border border-control-border bg-panel px-3 text-[13px] text-chalk focus:border-brass focus:outline-none"
            />
            <button
              type="button"
              disabled={!customTagInput.trim()}
              onClick={() => void handleApplyTag(customTagInput)}
              className="h-10 shrink-0 rounded-[7px] bg-brass px-3.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-40"
            >
              保存
            </button>
          </div>
        </section>
      )}

      {photos.length > 0 ? (
        <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {photos.map((item, idx) => (
            <SessionPhotoCard
              key={item.id}
              item={item}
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
