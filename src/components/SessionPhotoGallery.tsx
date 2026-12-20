import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Check, Loader2, Pencil, Trash2, X } from 'lucide-react';
import {
  addSessionPhotos,
  deleteMediaAsset,
  MAX_SESSION_PHOTOS,
  updateMediaAssetLabel,
} from '../db/repositories/mediaAssets';
import type { MediaAssetRecord } from '../db/types';
import { useBlobUrl, useSessionPhotos } from '../hooks/useMediaBlobUrl';
import { ImageLightboxModal } from './ImageLightboxModal';

const PHOTO_LABEL_PRESETS = ['確定画面', '枚数オーバー', 'グラフ', 'データ', '思い出', 'その他'] as const;

interface PhotoCardProps {
  item: MediaAssetRecord;
  onOpen: () => void;
  onEditLabel: () => void;
  onDelete: () => void;
  isEditing: boolean;
  editingLabel: string;
  onChangeEditingLabel: (val: string) => void;
  onSaveLabel: () => void;
  onCancelEdit: () => void;
}

function SessionPhotoCard({
  item,
  onOpen,
  onEditLabel,
  onDelete,
  isEditing,
  editingLabel,
  onChangeEditingLabel,
  onSaveLabel,
  onCancelEdit,
}: PhotoCardProps) {
  const url = useBlobUrl(item.blob);

  return (
    <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
      <button
        type="button"
        onClick={onOpen}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-panel active:opacity-85"
      >
        {url ? (
          <img
            src={url}
            alt={item.label || '実戦写真'}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[11px] text-pewter">
            読込中...
          </div>
        )}
      </button>

      {isEditing ? (
        <div className="space-y-1.5 border-t border-hairline p-1.5">
          <input
            type="text"
            value={editingLabel}
            onChange={(e) => onChangeEditingLabel(e.target.value)}
            placeholder="ラベル"
            className="h-7 w-full rounded-[5px] border border-brass/50 bg-panel px-2 text-[11.5px] text-chalk focus:outline-none"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={onCancelEdit}
              aria-label="キャンセル"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-hairline bg-panel text-pewter"
            >
              <X className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onSaveLabel}
              aria-label="ラベルを保存"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-brass text-on-brass"
            >
              <Check className="h-3 w-3" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1 border-t border-hairline px-2 py-1.5">
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-chalk">
            {item.label || '実戦写真'}
          </span>
          <button
            type="button"
            onClick={onEditLabel}
            aria-label="ラベルを編集"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-pewter hover:text-chalk active:bg-panel"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="写真を削除"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-pewter hover:text-crimson active:bg-panel"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}

interface SessionPhotoGalleryProps {
  sessionId: string;
  compact?: boolean;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 実戦記録の写真添付ギャラリー（確定画面・スランプグラフ・思い出など）
 * 端末ローカル専用（クラウド同期・シェア書き出し対象外）
 */
export function SessionPhotoGallery({
  sessionId,
  compact = false,
  onNotify,
}: SessionPhotoGalleryProps) {
  const photos = useSessionPhotos(sessionId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedLabel, setSelectedLabel] = useState<string>('確定画面');
  const [busy, setBusy] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    setBusy(true);
    try {
      const res = await addSessionPhotos(sessionId, files, selectedLabel);
      if (res.skippedCount > 0) {
        onNotify?.(
          `${res.added.length}枚追加しました（上限${MAX_SESSION_PHOTOS}枚のため${res.skippedCount}枚スキップ）`
        );
      } else {
        onNotify?.(`写真を${res.added.length}枚追加しました`);
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : '写真の保存に失敗しました',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLabel = async (id: string) => {
    await updateMediaAssetLabel(id, editingLabel);
    setEditingId(null);
    onNotify?.('写真ラベルを更新しました');
  };

  const handleDelete = async (id: string) => {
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
        className="hidden"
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
          className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-brass/50 bg-brass/12 px-2.5 text-[11.5px] font-semibold text-brass active:bg-brass/20 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          <span>写真を追加</span>
        </button>
      </div>

      {/* 追加時のタグ選択 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10.5px] text-pewter">タグ:</span>
        {PHOTO_LABEL_PRESETS.map((preset) => {
          const active = selectedLabel === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => setSelectedLabel(preset)}
              className={`h-6 rounded-[5px] border px-2 text-[10.5px] font-medium transition-colors ${
                active
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>

      {photos.length > 0 ? (
        <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {photos.map((item, idx) => (
            <SessionPhotoCard
              key={item.id}
              item={item}
              onOpen={() => setLightboxIndex(idx)}
              onEditLabel={() => {
                setEditingId(item.id);
                setEditingLabel(item.label);
              }}
              onDelete={() => void handleDelete(item.id)}
              isEditing={editingId === item.id}
              editingLabel={editingLabel}
              onChangeEditingLabel={setEditingLabel}
              onSaveLabel={() => void handleSaveLabel(item.id)}
              onCancelEdit={() => setEditingId(null)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-[8px] border border-dashed border-hairline bg-obsidian/60 px-3 py-3 text-center text-[11.5px] text-pewter">
          確定画面・スランプグラフ・記念写真などを残せます
        </div>
      )}

      <p className="text-[10.5px] leading-relaxed text-pewter/80">
        ※写真は端末内のみに保存され、クラウド同期やシェア画像には含まれません。
      </p>

      <ImageLightboxModal
        items={photos}
        initialIndex={lightboxIndex ?? 0}
        open={lightboxIndex !== null}
        onClose={() => setLightboxIndex(null)}
      />
    </section>
  );
}
